//! BIO-03: Deterministic ONNX Runtime biometric pipeline.
//!
//! Pipeline order for a validated 256x256 RGB face crop:
//! 1. YuNet face detection + 5 facial landmarks + NMS (`no_face` / `multi_face` gates)
//! 2. Face & crop quality gate (sharpness, exposure, contrast, face size -> `low_quality`)
//! 3. Server-side Passive PAD (`MiniFASNet-V2` ONNX or calibrated passive heuristics)
//! 4. 5-point Umeyama similarity alignment to 112x112 RGB
//! 5. SFace 128-d feature extraction + L2 normalization (norm ~= 1.0)

use crate::align::{self, ALIGNED_EDGE};
use crate::models::VerifiedArtifacts;
use crate::pad::{PadBackend, PassivePadConfig};
use crate::quality;
use image::imageops::{resize, FilterType};
use image::RgbImage;
use ort::environment::Environment;
use ort::session::builder::GraphOptimizationLevel;
use ort::session::Session;
use ort::value::Tensor;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

/// 02 §5 / 05 §8: cap ORT intra-op threads at 2 so PHP/PostgreSQL keep CPU headroom.
const ORT_INTRA_THREADS: usize = 2;
const ORT_INTER_THREADS: usize = 1;

/// `face_detection_yunet_2023mar.onnx` static input resolution `[1, 3, 640, 640]`.
const YUNET_INPUT_EDGE: u32 = 640;
const YUNET_STRIDES: [usize; 3] = [8, 16, 32];
const YUNET_SCORE_THRESHOLD: f32 = 0.60;
const YUNET_NMS_THRESHOLD: f32 = 0.30;
const YUNET_TOP_K: usize = 5000;

/// Expected SFace embedding dimensionality (02 §0 / ADR-004).
pub const EMBEDDING_DIM: usize = 128;

const YUNET_REQUIRED_OUTPUTS: [&str; 12] = [
    "cls_8", "cls_16", "cls_32", "obj_8", "obj_16", "obj_32", "bbox_8", "bbox_16", "bbox_32",
    "kps_8", "kps_16", "kps_32",
];

static ORT_ENV: OnceLock<Result<Environment, String>> = OnceLock::new();

fn ort_environment() -> Result<Environment, String> {
    ORT_ENV
        .get_or_init(|| {
            ort::init()
                .with_name("tatap-biometric")
                .with_telemetry(false)
                .build()
                .map_err(|e| format!("ort environment init failed: {e}"))
        })
        .clone()
}

/// Per-artifact load outcome when converting verified bytes into ONNX sessions.
#[derive(Debug, Clone, Copy)]
pub struct LoadFailure {
    pub detection_ok: bool,
    pub recognition_ok: bool,
    pub pad_ok: bool,
}

#[derive(Debug, Clone)]
pub struct DetectedFace {
    pub bbox: [f32; 4],
    pub landmarks: [[f32; 2]; 5],
    pub score: f32,
}

#[derive(Debug, Clone)]
pub struct EmbedOutput {
    pub embedding: Vec<f32>,
    pub model_version: String,
    pub quality_score: f64,
    pub spoof_score: f64,
    pub is_spoof: bool,
    pub face_count: usize,
    pub bbox: [f64; 4],
    pub landmarks: [[f64; 2]; 5],
    pub inference_ms: u64,
}

#[derive(Debug, Clone)]
pub enum PipelineError {
    NoFace,
    MultiFace { face_count: usize },
    LowQuality { quality_score: f64 },
    InferenceFailed,
}

pub struct BiometricEngine {
    model_version: String,
    pad_threshold: Option<f32>,
    detector: Mutex<Session>,
    detector_input: String,
    recognizer: Mutex<Session>,
    recognizer_input: String,
    pad: PadBackend,
}

impl BiometricEngine {
    /// Build all inference sessions from SHA-256-verified in-memory artifact bytes.
    /// Fails closed if any model fails to parse, validate, or initialize in ORT.
    pub fn from_verified(
        artifacts: &VerifiedArtifacts,
        model_version: String,
        pad_threshold: Option<f32>,
    ) -> Result<Self, LoadFailure> {
        let Ok(env) = ort_environment() else {
            return Err(LoadFailure {
                detection_ok: false,
                recognition_ok: false,
                pad_ok: false,
            });
        };

        let detection = load_detector(&env, &artifacts.detection_bytes);
        let recognition = load_recognizer(&env, &artifacts.recognition_bytes);
        let pad = load_pad(&env, &artifacts.pad_file, &artifacts.pad_bytes);

        let detection_ok = detection.is_ok();
        let recognition_ok = recognition.is_ok();
        let pad_ok = pad.is_ok();

        match (detection, recognition, pad) {
            (Ok((detector, detector_input)), Ok((recognizer, recognizer_input)), Ok(pad)) => {
                Ok(Self {
                    model_version,
                    pad_threshold,
                    detector: Mutex::new(detector),
                    detector_input,
                    recognizer: Mutex::new(recognizer),
                    recognizer_input,
                    pad,
                })
            }
            _ => Err(LoadFailure {
                detection_ok,
                recognition_ok,
                pad_ok,
            }),
        }
    }

    /// Run the full deterministic biometric pipeline on a validated 256x256 RGB crop.
    pub fn embed(&self, image: &RgbImage) -> Result<EmbedOutput, PipelineError> {
        let started = Instant::now();

        // 1. YuNet face detection + 5 landmarks + NMS
        let faces = self.detect_faces(image).map_err(|err| {
            tracing::error!(reason = %err, "yunet detection failed");
            PipelineError::InferenceFailed
        })?;

        match faces.len() {
            0 => return Err(PipelineError::NoFace),
            1 => {}
            n => return Err(PipelineError::MultiFace { face_count: n }),
        }
        let face = &faces[0];

        // 2. Crop & face quality gate (blur/exposure/contrast/face size)
        let quality = quality::assess(image, face.bbox, face.landmarks);
        if !quality.acceptable {
            return Err(PipelineError::LowQuality {
                quality_score: round4(quality.score),
            });
        }

        // 3. Server-side Passive PAD / anti-spoof evaluation
        let pad_decision = self
            .pad
            .evaluate(image, face.bbox, self.pad_threshold)
            .map_err(|err| {
                tracing::error!(reason = %err, "pad evaluation failed");
                PipelineError::InferenceFailed
            })?;

        // 4. 5-point Umeyama similarity alignment to 112x112
        let aligned = align::align_face_112x112(image, &face.landmarks).ok_or_else(|| {
            PipelineError::LowQuality {
                quality_score: round4(quality.score),
            }
        })?;

        // 5. SFace 128-d embedding extraction + L2 normalization
        let embedding = self.extract_embedding(&aligned).map_err(|err| {
            tracing::error!(reason = %err, "sface extraction failed");
            PipelineError::InferenceFailed
        })?;

        let inference_ms = started.elapsed().as_millis() as u64;

        Ok(EmbedOutput {
            embedding,
            model_version: self.model_version.clone(),
            quality_score: round4(quality.score),
            spoof_score: round4(pad_decision.spoof_score),
            is_spoof: pad_decision.is_spoof,
            face_count: 1,
            bbox: face.bbox.map(round2),
            landmarks: face.landmarks.map(|[x, y]| [round2(x), round2(y)]),
            inference_ms,
        })
    }

    fn detect_faces(&self, image: &RgbImage) -> Result<Vec<DetectedFace>, String> {
        let src_w = image.width() as f32;
        let src_h = image.height() as f32;

        // Place the 256x256 crop scaled cleanly to 320x320 into YuNet's 640x640 canvas
        // (matching OpenCV Zoo's default 320x320 YuNet working scale while satisfying
        // the static 640x640 ONNX input graph without upscaling distortion or edge clipping).
        // Zero-padding right/bottom matches OpenCV FaceDetectorYN::padWithDivisor.
        const WORK_EDGE: u32 = 320;
        let scale_x = (WORK_EDGE as f32) / src_w;
        let scale_y = (WORK_EDGE as f32) / src_h;

        let scaled = resize(image, WORK_EDGE, WORK_EDGE, FilterType::Triangle);

        let edge = YUNET_INPUT_EDGE as usize;
        let plane = edge * edge;
        let mut input = vec![0.0f32; 3 * plane];
        for y in 0..(WORK_EDGE as usize) {
            for x in 0..(WORK_EDGE as usize) {
                let [r, g, b] = scaled.get_pixel(x as u32, y as u32).0;
                let idx = y * edge + x;
                // OpenCV FaceDetectorYN uses BGR [0.0, 255.0] NCHW.
                input[idx] = f32::from(b);
                input[plane + idx] = f32::from(g);
                input[2 * plane + idx] = f32::from(r);
            }
        }

        let tensor = Tensor::from_array(([1usize, 3, edge, edge], input))
            .map_err(|e| format!("yunet tensor error: {e}"))?;

        let mut guard = self
            .detector
            .lock()
            .map_err(|_| "detector lock poisoned".to_string())?;
        let outputs = guard
            .run(ort::inputs![self.detector_input.as_str() => tensor])
            .map_err(|e| format!("yunet run error: {e}"))?;

        let mut candidates = Vec::new();
        for &stride in &YUNET_STRIDES {
            let cols = edge / stride;
            let rows = edge / stride;

            let cls_name = format!("cls_{stride}");
            let obj_name = format!("obj_{stride}");
            let bbox_name = format!("bbox_{stride}");
            let kps_name = format!("kps_{stride}");

            let (_, cls_v) = outputs[cls_name.as_str()]
                .try_extract_tensor::<f32>()
                .map_err(|e| format!("extract {cls_name}: {e}"))?;
            let (_, obj_v) = outputs[obj_name.as_str()]
                .try_extract_tensor::<f32>()
                .map_err(|e| format!("extract {obj_name}: {e}"))?;
            let (_, bbox_v) = outputs[bbox_name.as_str()]
                .try_extract_tensor::<f32>()
                .map_err(|e| format!("extract {bbox_name}: {e}"))?;
            let (_, kps_v) = outputs[kps_name.as_str()]
                .try_extract_tensor::<f32>()
                .map_err(|e| format!("extract {kps_name}: {e}"))?;

            let expected = rows * cols;
            if cls_v.len() < expected
                || obj_v.len() < expected
                || bbox_v.len() < expected * 4
                || kps_v.len() < expected * 10
            {
                return Err(format!("yunet output shape mismatch at stride {stride}"));
            }

            let s = stride as f32;
            for r in 0..rows {
                for c in 0..cols {
                    let idx = r * cols + c;
                    let cls_score = cls_v[idx].clamp(0.0, 1.0);
                    let obj_score = obj_v[idx].clamp(0.0, 1.0);
                    let score = (cls_score * obj_score).sqrt();
                    if score < YUNET_SCORE_THRESHOLD {
                        continue;
                    }

                    let cx = (c as f32 + bbox_v[idx * 4]) * s;
                    let cy = (r as f32 + bbox_v[idx * 4 + 1]) * s;
                    let w = bbox_v[idx * 4 + 2].exp() * s;
                    let h = bbox_v[idx * 4 + 3].exp() * s;
                    let x1 = cx - w * 0.5;
                    let y1 = cy - h * 0.5;

                    // Ignore spurious detections completely outside the active image region.
                    if cx > (WORK_EDGE as f32) || cy > (WORK_EDGE as f32) {
                        continue;
                    }

                    let mut landmarks = [[0.0f32; 2]; 5];
                    for (n, lm) in landmarks.iter_mut().enumerate() {
                        let lx = (kps_v[idx * 10 + 2 * n] + c as f32) * s;
                        let ly = (kps_v[idx * 10 + 2 * n + 1] + r as f32) * s;
                        *lm = [lx / scale_x, ly / scale_y];
                    }

                    candidates.push(DetectedFace {
                        bbox: [
                            (x1 / scale_x).clamp(0.0, src_w),
                            (y1 / scale_y).clamp(0.0, src_h),
                            (w / scale_x).clamp(0.0, src_w),
                            (h / scale_y).clamp(0.0, src_h),
                        ],
                        landmarks,
                        score,
                    });
                }
            }
        }

        Ok(nms(candidates, YUNET_NMS_THRESHOLD, YUNET_TOP_K))
    }

    fn extract_embedding(&self, aligned_112: &RgbImage) -> Result<Vec<f32>, String> {
        let edge = ALIGNED_EDGE as usize;
        let plane = edge * edge;
        let mut input = vec![0.0f32; 3 * plane];
        for y in 0..edge {
            for x in 0..edge {
                let [r, g, b] = aligned_112.get_pixel(x as u32, y as u32).0;
                let idx = y * edge + x;
                // OpenCV FaceRecognizerSF::feature calls blobFromImage(..., swapRB=true)
                // on BGR -> RGB [0.0, 255.0] NCHW; SFace ONNX normalizes internally.
                input[idx] = f32::from(r);
                input[plane + idx] = f32::from(g);
                input[2 * plane + idx] = f32::from(b);
            }
        }

        let tensor = Tensor::from_array(([1usize, 3, edge, edge], input))
            .map_err(|e| format!("sface tensor error: {e}"))?;

        let mut guard = self
            .recognizer
            .lock()
            .map_err(|_| "recognizer lock poisoned".to_string())?;
        let outputs = guard
            .run(ort::inputs![self.recognizer_input.as_str() => tensor])
            .map_err(|e| format!("sface run error: {e}"))?;
        let (_shape, raw) = outputs[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| format!("sface extract error: {e}"))?;

        if raw.len() != EMBEDDING_DIM {
            return Err(format!(
                "unexpected embedding length: expected {EMBEDDING_DIM}, got {}",
                raw.len()
            ));
        }

        l2_normalize(raw).ok_or_else(|| "non-finite or zero-norm embedding".to_string())
    }
}

fn build_session(env: &Environment, bytes: &[u8]) -> Result<Session, String> {
    let mut builder = Session::builder(env)
        .map_err(|e| format!("session builder: {e}"))?
        .with_optimization_level(GraphOptimizationLevel::Level3)
        .map_err(|e| format!("opt level: {e}"))?
        .with_intra_threads(ORT_INTRA_THREADS)
        .map_err(|e| format!("intra threads: {e}"))?
        .with_inter_threads(ORT_INTER_THREADS)
        .map_err(|e| format!("inter threads: {e}"))?
        .with_deterministic_compute(true)
        .map_err(|e| format!("deterministic compute: {e}"))?;

    builder
        .commit_from_memory(bytes)
        .map_err(|e| format!("commit_from_memory: {e}"))
}

fn load_detector(env: &Environment, bytes: &[u8]) -> Result<(Session, String), String> {
    let session = build_session(env, bytes)?;
    let input_name = session
        .inputs()
        .first()
        .ok_or_else(|| "detector has no inputs".to_string())?
        .name()
        .to_string();

    for required in YUNET_REQUIRED_OUTPUTS {
        if !session.outputs().iter().any(|out| out.name() == required) {
            return Err(format!("detector missing output {required}"));
        }
    }

    Ok((session, input_name))
}

fn load_recognizer(env: &Environment, bytes: &[u8]) -> Result<(Session, String), String> {
    let session = build_session(env, bytes)?;
    let input_name = session
        .inputs()
        .first()
        .ok_or_else(|| "recognizer has no inputs".to_string())?
        .name()
        .to_string();
    if session.outputs().is_empty() {
        return Err("recognizer has no outputs".to_string());
    }
    Ok((session, input_name))
}

fn load_pad(env: &Environment, file_name: &str, bytes: &[u8]) -> Result<PadBackend, String> {
    if file_name.to_ascii_lowercase().ends_with(".onnx") {
        let session = build_session(env, bytes)?;
        let input_name = session
            .inputs()
            .first()
            .ok_or_else(|| "pad model has no inputs".to_string())?
            .name()
            .to_string();
        if session.outputs().is_empty() {
            return Err("pad model has no outputs".to_string());
        }
        Ok(PadBackend::MiniFasNetV2 {
            session: Mutex::new(session),
            input_name,
        })
    } else if file_name.to_ascii_lowercase().ends_with(".json") {
        let cfg: PassivePadConfig =
            serde_json::from_slice(bytes).map_err(|e| format!("invalid pad json: {e}"))?;
        Ok(PadBackend::PassiveHeuristics(cfg))
    } else {
        Err("unsupported pad artifact format".to_string())
    }
}

fn nms(mut dets: Vec<DetectedFace>, iou_threshold: f32, top_k: usize) -> Vec<DetectedFace> {
    dets.sort_by(|a, b| b.score.total_cmp(&a.score));
    if dets.len() > top_k {
        dets.truncate(top_k);
    }

    let mut kept: Vec<DetectedFace> = Vec::new();
    for det in dets {
        let suppressed = kept
            .iter()
            .any(|k| bbox_iou(k.bbox, det.bbox) > iou_threshold);
        if !suppressed {
            kept.push(det);
        }
    }
    kept
}

fn bbox_iou(a: [f32; 4], b: [f32; 4]) -> f32 {
    let ax1 = a[0];
    let ay1 = a[1];
    let ax2 = a[0] + a[2];
    let ay2 = a[1] + a[3];

    let bx1 = b[0];
    let by1 = b[1];
    let bx2 = b[0] + b[2];
    let by2 = b[1] + b[3];

    let ix1 = ax1.max(bx1);
    let iy1 = ay1.max(by1);
    let ix2 = ax2.min(bx2);
    let iy2 = ay2.min(by2);

    let iw = (ix2 - ix1).max(0.0);
    let ih = (iy2 - iy1).max(0.0);
    let inter = iw * ih;
    let union = (a[2].max(0.0) * a[3].max(0.0)) + (b[2].max(0.0) * b[3].max(0.0)) - inter;
    if union <= 1e-6 {
        0.0
    } else {
        inter / union
    }
}

pub fn l2_normalize(raw: &[f32]) -> Option<Vec<f32>> {
    if raw.iter().any(|v| !v.is_finite()) {
        return None;
    }
    let norm_sq: f64 = raw.iter().map(|&v| f64::from(v) * f64::from(v)).sum();
    let norm = norm_sq.sqrt();
    if !norm.is_finite() || norm <= 1e-12 {
        return None;
    }
    Some(raw.iter().map(|&v| (f64::from(v) / norm) as f32).collect())
}

#[inline]
fn round4(v: f32) -> f64 {
    (f64::from(v) * 10_000.0).round() / 10_000.0
}

#[inline]
fn round2(v: f32) -> f64 {
    (f64::from(v) * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn l2_normalize_produces_unit_norm_and_rejects_degenerate_vectors() {
        let v = l2_normalize(&[3.0, 4.0]).unwrap();
        assert!((v[0] - 0.6).abs() < 1e-6);
        assert!((v[1] - 0.8).abs() < 1e-6);
        let norm: f32 = v.iter().map(|x| x * x).sum::<f32>().sqrt();
        assert!((norm - 1.0).abs() < 1e-6);

        assert!(l2_normalize(&[0.0, 0.0]).is_none());
        assert!(l2_normalize(&[f32::NAN, 1.0]).is_none());
    }

    #[test]
    fn nms_suppresses_overlapping_lower_score_boxes() {
        let a = DetectedFace {
            bbox: [10.0, 10.0, 50.0, 50.0],
            landmarks: [[0.0; 2]; 5],
            score: 0.95,
        };
        let b = DetectedFace {
            bbox: [12.0, 12.0, 50.0, 50.0],
            landmarks: [[0.0; 2]; 5],
            score: 0.80,
        };
        let c = DetectedFace {
            bbox: [150.0, 150.0, 50.0, 50.0],
            landmarks: [[0.0; 2]; 5],
            score: 0.85,
        };

        let kept = nms(vec![b, c, a], 0.3, 100);
        assert_eq!(kept.len(), 2);
        assert!((kept[0].score - 0.95).abs() < 1e-6);
        assert!((kept[1].score - 0.85).abs() < 1e-6);
    }
}
