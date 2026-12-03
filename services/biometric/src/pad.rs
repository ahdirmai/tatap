//! BIO-03: Server-side Passive Presentation Attack Detection (PAD / anti-spoof).
//!
//! Primary mode runs the Apache-2.0 MiniFASNet-V2 (`2.7_80x80`) ONNX model from
//! `minivision-ai/Silent-Face-Anti-Spoofing`, using its exact 2.7x context crop,
//! 80x80 BGR `[0, 255]` input tensor, and 3-class softmax (`index 1 = live`).
//! Also provides a calibrated multi-signal passive PAD analyzer (Laplacian texture,
//! high-frequency moire/screen-grid energy, specular glare, YCbCr skin gamut, and
//! rectangular bezel/frame detection) for JSON-calibrated deployments and diagnostics.

use image::imageops::{crop_imm, resize, FilterType};
use image::RgbImage;
use ort::session::Session;
use ort::value::Tensor;
use serde::Deserialize;
use std::sync::Mutex;

pub const DEFAULT_PAD_THRESHOLD: f32 = 0.50;
const MINIFASNET_SCALE: f32 = 2.7;
const MINIFASNET_INPUT_EDGE: u32 = 80;

/// Calibration parameters when `manifest.json` specifies a JSON passive-PAD artifact.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PassivePadConfig {
    pub spoof_threshold: f32,
    pub moire_weight: f32,
    pub specular_weight: f32,
    pub gamut_weight: f32,
    pub border_weight: f32,
    pub flatness_weight: f32,
}

impl Default for PassivePadConfig {
    fn default() -> Self {
        Self {
            spoof_threshold: DEFAULT_PAD_THRESHOLD,
            moire_weight: 0.25,
            specular_weight: 0.15,
            gamut_weight: 0.25,
            border_weight: 0.20,
            flatness_weight: 0.15,
        }
    }
}

pub enum PadBackend {
    MiniFasNetV2 {
        session: Mutex<Session>,
        input_name: String,
    },
    PassiveHeuristics(PassivePadConfig),
}

#[derive(Debug, Clone, Copy)]
pub struct PadDecision {
    pub spoof_score: f32,
    pub is_spoof: bool,
}

impl PadBackend {
    pub fn evaluate(
        &self,
        image: &RgbImage,
        bbox: [f32; 4],
        threshold_override: Option<f32>,
    ) -> Result<PadDecision, String> {
        match self {
            Self::MiniFasNetV2 {
                session,
                input_name,
            } => {
                let threshold = threshold_override.unwrap_or(DEFAULT_PAD_THRESHOLD);
                let input_data = preprocess_minifasnet_bgr(image, bbox);
                let tensor = Tensor::from_array((
                    [
                        1usize,
                        3,
                        MINIFASNET_INPUT_EDGE as usize,
                        MINIFASNET_INPUT_EDGE as usize,
                    ],
                    input_data,
                ))
                .map_err(|e| format!("pad input tensor error: {e}"))?;

                let mut guard = session
                    .lock()
                    .map_err(|_| "pad session lock poisoned".to_string())?;
                let outputs = guard
                    .run(ort::inputs![input_name.as_str() => tensor])
                    .map_err(|e| format!("pad inference error: {e}"))?;
                let (_shape, logits) = outputs[0]
                    .try_extract_tensor::<f32>()
                    .map_err(|e| format!("pad output extract error: {e}"))?;
                if logits.len() < 3 {
                    return Err(format!("unexpected pad output length: {}", logits.len()));
                }

                let probs = softmax3([logits[0], logits[1], logits[2]]);
                // Per minivision-ai/Silent-Face-Anti-Spoofing/test.py:
                // class 1 = Real/Live face; classes 0 and 2 = Print/Replay spoof.
                let live_prob = probs[1];
                if !live_prob.is_finite() {
                    return Err("non-finite pad probability".to_string());
                }
                let spoof_score = (1.0 - live_prob).clamp(0.0, 1.0);
                Ok(PadDecision {
                    spoof_score,
                    is_spoof: spoof_score >= threshold,
                })
            }
            Self::PassiveHeuristics(cfg) => {
                let threshold = threshold_override.unwrap_or(cfg.spoof_threshold);
                let signals = analyze_passive_signals(image, bbox);
                let spoof_score = signals.weighted_spoof_score(cfg);
                Ok(PadDecision {
                    spoof_score,
                    is_spoof: spoof_score >= threshold,
                })
            }
        }
    }
}

/// Crop with 2.7x scale around the face bounding-box center (matching
/// `Silent-Face-Anti-Spoofing/src/generate_patches.py::CropImage::_get_new_box`),
/// resize to 80x80, and pack as NCHW BGR float32 in `[0.0, 255.0]`.
pub fn preprocess_minifasnet_bgr(image: &RgbImage, bbox: [f32; 4]) -> Vec<f32> {
    let (x0, y0, w, h) = expanded_crop_box(image.width(), image.height(), bbox, MINIFASNET_SCALE);
    let patch = crop_imm(image, x0, y0, w, h).to_image();
    let resized = resize(
        &patch,
        MINIFASNET_INPUT_EDGE,
        MINIFASNET_INPUT_EDGE,
        FilterType::Triangle,
    );

    let edge = MINIFASNET_INPUT_EDGE as usize;
    let plane = edge * edge;
    let mut tensor = vec![0.0f32; 3 * plane];
    for y in 0..edge {
        for x in 0..edge {
            let [r, g, b] = resized.get_pixel(x as u32, y as u32).0;
            let idx = y * edge + x;
            // BGR channel order, [0.0, 255.0] per Silent-Face-Anti-Spoofing/src/data_io/functional.py
            tensor[idx] = f32::from(b);
            tensor[plane + idx] = f32::from(g);
            tensor[2 * plane + idx] = f32::from(r);
        }
    }
    tensor
}

/// Exact port of `CropImage::_get_new_box(src_w, src_h, bbox, scale)`.
fn expanded_crop_box(src_w: u32, src_h: u32, bbox: [f32; 4], scale: f32) -> (u32, u32, u32, u32) {
    let sw = src_w as f32;
    let sh = src_h as f32;
    let x = bbox[0];
    let y = bbox[1];
    let bw = bbox[2].max(1.0);
    let bh = bbox[3].max(1.0);

    let eff_scale = ((sh - 1.0) / bh).min(((sw - 1.0) / bw).min(scale));
    let new_w = bw * eff_scale;
    let new_h = bh * eff_scale;
    let cx = x + bw * 0.5;
    let cy = y + bh * 0.5;

    let mut lt_x = cx - new_w * 0.5;
    let mut lt_y = cy - new_h * 0.5;
    let mut rb_x = cx + new_w * 0.5;
    let mut rb_y = cy + new_h * 0.5;

    if lt_x < 0.0 {
        rb_x -= lt_x;
        lt_x = 0.0;
    }
    if lt_y < 0.0 {
        rb_y -= lt_y;
        lt_y = 0.0;
    }
    if rb_x > sw - 1.0 {
        lt_x -= rb_x - (sw - 1.0);
        rb_x = sw - 1.0;
    }
    if rb_y > sh - 1.0 {
        lt_y -= rb_y - (sh - 1.0);
        rb_y = sh - 1.0;
    }

    let x0 = (lt_x.max(0.0) as u32).min(src_w.saturating_sub(1));
    let y0 = (lt_y.max(0.0) as u32).min(src_h.saturating_sub(1));
    let x1 = ((rb_x as u32) + 1).clamp(x0 + 1, src_w);
    let y1 = ((rb_y as u32) + 1).clamp(y0 + 1, src_h);
    (x0, y0, x1 - x0, y1 - y0)
}

fn softmax3(logits: [f32; 3]) -> [f32; 3] {
    let max_v = logits[0].max(logits[1]).max(logits[2]);
    let e0 = (logits[0] - max_v).exp();
    let e1 = (logits[1] - max_v).exp();
    let e2 = (logits[2] - max_v).exp();
    let sum = e0 + e1 + e2;
    if !sum.is_finite() || sum <= 0.0 {
        return [0.0, 0.0, 0.0];
    }
    [e0 / sum, e1 / sum, e2 / sum]
}

/// Multi-signal passive PAD features for JSON-calibrated deployments and diagnostics.
#[derive(Debug, Clone, Copy)]
pub struct PassiveSignals {
    pub moire_risk: f32,
    pub specular_risk: f32,
    pub gamut_risk: f32,
    pub border_risk: f32,
    pub flatness_risk: f32,
}

impl PassiveSignals {
    pub fn weighted_spoof_score(&self, cfg: &PassivePadConfig) -> f32 {
        let weight_sum = (cfg.moire_weight
            + cfg.specular_weight
            + cfg.gamut_weight
            + cfg.border_weight
            + cfg.flatness_weight)
            .max(1e-6);
        let raw = cfg.moire_weight * self.moire_risk
            + cfg.specular_weight * self.specular_risk
            + cfg.gamut_weight * self.gamut_risk
            + cfg.border_weight * self.border_risk
            + cfg.flatness_weight * self.flatness_risk;
        (raw / weight_sum).clamp(0.0, 1.0)
    }
}

/// Compute multi-signal passive anti-spoof indicators on the 256x256 crop:
/// high-frequency screen-grid/moire energy, specular glare, YCbCr skin-gamut
/// plausibility, border-frame edges, and Laplacian flatness.
pub fn analyze_passive_signals(image: &RgbImage, bbox: [f32; 4]) -> PassiveSignals {
    let img_w = image.width() as i32;
    let img_h = image.height() as i32;
    let x0 = (bbox[0].floor() as i32).clamp(0, img_w.saturating_sub(1));
    let y0 = (bbox[1].floor() as i32).clamp(0, img_h.saturating_sub(1));
    let x1 = ((bbox[0] + bbox[2]).ceil() as i32).clamp(x0 + 1, img_w);
    let y1 = ((bbox[1] + bbox[3]).ceil() as i32).clamp(y0 + 1, img_h);

    let roi_w = (x1 - x0) as usize;
    let roi_h = (y1 - y0) as usize;
    let mut luma = Vec::with_capacity(roi_w * roi_h);

    let mut specular_count = 0usize;
    let mut skin_count = 0usize;
    let total = (roi_w * roi_h).max(1);

    for y in y0..y1 {
        for x in x0..x1 {
            let [r_u8, g_u8, b_u8] = image.get_pixel(x as u32, y as u32).0;
            let r = f64::from(r_u8);
            let g = f64::from(g_u8);
            let b = f64::from(b_u8);

            let y_val = 0.299 * r + 0.587 * g + 0.114 * b;
            let cb = 128.0 - 0.168736 * r - 0.331264 * g + 0.5 * b;
            let cr = 128.0 + 0.5 * r - 0.418688 * g - 0.081312 * b;
            luma.push(y_val);

            let max_c = r.max(g).max(b);
            let min_c = r.min(g).min(b);
            let sat = if max_c > 1.0 {
                (max_c - min_c) / max_c
            } else {
                0.0
            };
            if y_val > 246.0 && sat < 0.12 {
                specular_count += 1;
            }
            if (77.0..=127.0).contains(&cb) && (133.0..=173.0).contains(&cr) {
                skin_count += 1;
            }
        }
    }

    // 1. High-frequency moire / screen-grid indicator: ratio of second-order
    // checkerboard oscillation to first-order gradient energy.
    let mut hf_energy = 0.0f64;
    let mut grad_energy = 0.0f64;
    if roi_w >= 4 && roi_h >= 4 {
        for y in 1..(roi_h - 1) {
            for x in 1..(roi_w - 1) {
                let c = luma[y * roi_w + x];
                let gx = (luma[y * roi_w + (x + 1)] - luma[y * roi_w + (x - 1)]).abs();
                let gy = (luma[(y + 1) * roi_w + x] - luma[(y - 1) * roi_w + x]).abs();
                let osc = (luma[y * roi_w + (x - 1)] - 2.0 * c + luma[y * roi_w + (x + 1)]).abs()
                    + (luma[(y - 1) * roi_w + x] - 2.0 * c + luma[(y + 1) * roi_w + x]).abs();
                grad_energy += gx + gy;
                hf_energy += osc;
            }
        }
    }
    let hf_ratio = if grad_energy > 1e-3 {
        (hf_energy / grad_energy) as f32
    } else {
        0.0
    };
    // Natural faces typically have hf_ratio < 1.15; high-frequency screen grids spike above ~1.45.
    let moire_risk = ((hf_ratio - 1.15) / 0.85).clamp(0.0, 1.0);

    // 2. Specular glare ratio (screen reflection hotspots).
    let specular_ratio = (specular_count as f32) / (total as f32);
    let specular_risk = ((specular_ratio - 0.03) / 0.12).clamp(0.0, 1.0);

    // 3. YCbCr skin chrominance plausibility (catches grayscale paper printouts / blue screens).
    let skin_ratio = (skin_count as f32) / (total as f32);
    let gamut_risk = ((0.35 - skin_ratio) / 0.30).clamp(0.0, 1.0);

    // 4. Flatness risk from Laplacian variance (printed/defocused replay).
    let lap_var = crate::quality::compute_laplacian_variance(&luma, roi_w, roi_h) as f32;
    let flatness_risk = ((45.0 - lap_var) / 40.0).clamp(0.0, 1.0);

    // 5. Border-frame check: detects dark/uniform bezel strips along image edges.
    let border_risk = detect_border_frame(image);

    PassiveSignals {
        moire_risk,
        specular_risk,
        gamut_risk,
        border_risk,
        flatness_risk,
    }
}

fn detect_border_frame(image: &RgbImage) -> f32 {
    let w = image.width();
    let h = image.height();
    if w < 32 || h < 32 {
        return 0.0;
    }

    let mut uniform_strips = 0u32;
    let strips: [(u32, u32, u32, u32); 4] = [
        (0, 0, w, 6),     // top strip
        (0, h - 6, w, 6), // bottom strip
        (0, 0, 6, h),     // left strip
        (w - 6, 0, 6, h), // right strip
    ];
    for (sx, sy, sw, sh) in strips {
        let mut sum = 0.0f64;
        let mut sum_sq = 0.0f64;
        let mut n = 0usize;
        for y in sy..(sy + sh) {
            for x in sx..(sx + sw) {
                let p = image.get_pixel(x, y).0;
                let yv =
                    0.299 * f64::from(p[0]) + 0.587 * f64::from(p[1]) + 0.114 * f64::from(p[2]);
                sum += yv;
                sum_sq += yv * yv;
                n += 1;
            }
        }
        let mean = sum / (n.max(1) as f64);
        let std = (sum_sq / (n.max(1) as f64) - mean * mean).max(0.0).sqrt();
        // Uniform black/dark phone bezel along the border
        if mean < 18.0 && std < 6.0 {
            uniform_strips += 1;
        }
    }

    match uniform_strips {
        0 => 0.0,
        1 => 0.2,
        2 => 0.6,
        _ => 1.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgb;

    #[test]
    fn softmax3_sums_to_one_and_is_shift_invariant() {
        let a = softmax3([1.0, 4.0, -2.0]);
        let b = softmax3([1001.0, 1004.0, 998.0]);
        assert!((a[0] + a[1] + a[2] - 1.0).abs() < 1e-6);
        for i in 0..3 {
            assert!((a[i] - b[i]).abs() < 1e-6);
        }
        assert!(a[1] > 0.9);
    }

    #[test]
    fn expanded_crop_box_stays_within_image_bounds() {
        let (x, y, w, h) = expanded_crop_box(256, 256, [60.0, 50.0, 120.0, 140.0], 2.7);
        assert!(x + w <= 256);
        assert!(y + h <= 256);
        assert!(w > 0 && h > 0);
    }

    #[test]
    fn passive_signals_flag_grayscale_flat_bezel_image() {
        let mut img = RgbImage::from_pixel(256, 256, Rgb([140, 140, 140]));
        // Draw dark phone bezel around all 4 edges
        for y in 0..256 {
            for x in 0..256 {
                if !(10..246).contains(&x) || !(10..246).contains(&y) {
                    img.put_pixel(x, y, Rgb([4, 4, 4]));
                }
            }
        }
        let signals = analyze_passive_signals(&img, [48.0, 48.0, 160.0, 160.0]);
        assert!(signals.gamut_risk > 0.8);
        assert!(signals.border_risk > 0.8);
        assert!(signals.flatness_risk > 0.8);
        let score = signals.weighted_spoof_score(&PassivePadConfig::default());
        assert!(score > 0.5, "expected high spoof score, got {score}");
    }
}
