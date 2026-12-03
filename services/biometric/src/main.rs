mod align;
mod crop;
mod models;
mod pad;
mod pipeline;
mod quality;

use axum::{
    extract::{DefaultBodyLimit, FromRequest, Multipart, Request, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use models::ModelHealth;
use pipeline::{BiometricEngine, PipelineError};
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::Semaphore;
use tracing_subscriber::EnvFilter;

const SERVICE_TOKEN_ENV: &str = "BIOMETRIC_SERVICE_TOKEN";
const MODEL_VERSION_ENV: &str = "FACE_MODEL_VERSION";
const MODELS_DIR_ENV: &str = "BIOMETRIC_MODELS_DIR";
const PAD_THRESHOLD_ENV: &str = "BIOMETRIC_PAD_THRESHOLD";
const DEFAULT_MODELS_DIR: &str = "/app/models";

/// Multipart envelope overhead on top of the 40 KB crop ceiling.
const MAX_REQUEST_BYTES: usize = crop::MAX_CROP_BYTES + 8 * 1024;
/// 05 §8: biometric inference concurrency is capped at 2.
const MAX_CONCURRENT_INFERENCE: usize = 2;

#[derive(Clone)]
struct AppState {
    token: String,
    models: ModelHealth,
    engine: Option<Arc<BiometricEngine>>,
    inference: Arc<Semaphore>,
}

fn app(
    token: impl Into<String>,
    models: ModelHealth,
    engine: Option<Arc<BiometricEngine>>,
) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/v1/embed", post(embed))
        .layer(DefaultBodyLimit::max(MAX_REQUEST_BYTES))
        .with_state(AppState {
            token: token.into(),
            models,
            engine,
            inference: Arc::new(Semaphore::new(MAX_CONCURRENT_INFERENCE)),
        })
}

/// Inspect, SHA-256-verify, and load ONNX sessions at startup.
/// Fails closed if the manifest is missing/invalid, any digest mismatches,
/// or any ONNX session fails to initialize.
fn load_runtime(
    models_dir: &Path,
    expected_version: &str,
    pad_threshold: Option<f32>,
) -> (ModelHealth, Option<Arc<BiometricEngine>>) {
    let inventory = models::load_verified(models_dir, expected_version);
    let mut health = inventory.health;

    let Some(artifacts) = inventory.artifacts else {
        return (health, None);
    };

    match BiometricEngine::from_verified(&artifacts, health.version.clone(), pad_threshold) {
        Ok(engine) => (health, Some(Arc::new(engine))),
        Err(failure) => {
            health.loaded = false;
            if !failure.detection_ok {
                health.detection = models::LOAD_FAILED;
            }
            if !failure.recognition_ok {
                health.recognition = models::LOAD_FAILED;
            }
            if !failure.pad_ok {
                health.pad = models::LOAD_FAILED;
            }
            (health, None)
        }
    }
}

async fn health(State(state): State<AppState>) -> Json<Value> {
    Json(json!({
        "status": "ok",
        "service": "biometric",
        "version": env!("CARGO_PKG_VERSION"),
        "model": {
            "loaded": state.models.loaded,
            "version": state.models.version,
            "artifacts": {
                "detection": state.models.detection,
                "recognition": state.models.recognition,
                "pad": state.models.pad,
            },
        }
    }))
}

async fn embed(State(state): State<AppState>, request: Request) -> Response {
    // 03 §4.8: token check precedes parsing, decoding, and inference.
    if !authorized(request.headers(), &state.token) {
        let mut response = error(StatusCode::UNAUTHORIZED, "unauthorized");
        response
            .headers_mut()
            .insert(header::WWW_AUTHENTICATE, HeaderValue::from_static("Bearer"));
        return response;
    }

    if content_length(request.headers()).is_some_and(|length| length > MAX_REQUEST_BYTES as u64) {
        return error(StatusCode::PAYLOAD_TOO_LARGE, "payload_too_large");
    }

    let is_multipart = request
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| {
            value
                .trim_start()
                .to_ascii_lowercase()
                .starts_with("multipart/form-data")
        });
    if !is_multipart {
        return error(StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_media_type");
    }

    let mut multipart = match Multipart::from_request(request, &state).await {
        Ok(multipart) => multipart,
        Err(_) => return error(StatusCode::BAD_REQUEST, "invalid_multipart"),
    };

    let mut bytes = None;
    loop {
        match multipart.next_field().await {
            Ok(Some(field)) if field.name() == Some("face_crop") => match field.bytes().await {
                Ok(field_bytes) => {
                    bytes = Some(field_bytes.to_vec());
                    break;
                }
                Err(err) => return multipart_error(err.status()),
            },
            Ok(Some(_)) => continue,
            Ok(None) => break,
            Err(err) => return multipart_error(err.status()),
        }
    }

    let Some(bytes) = bytes else {
        return error(StatusCode::UNPROCESSABLE_ENTITY, "missing_face_crop");
    };
    let image = match crop::decode_crop(Some(crop::JPEG_CONTENT_TYPE), &bytes) {
        Ok(image) => image,
        Err(err) => {
            let status = match err {
                crop::CropError::TooLarge => StatusCode::PAYLOAD_TOO_LARGE,
                crop::CropError::UnsupportedMediaType => StatusCode::UNSUPPORTED_MEDIA_TYPE,
                _ => StatusCode::UNPROCESSABLE_ENTITY,
            };
            return error(status, err.code());
        }
    };

    let _permit = state
        .inference
        .acquire()
        .await
        .expect("inference semaphore is never closed");

    let Some(engine) = state.engine.clone() else {
        return error(StatusCode::SERVICE_UNAVAILABLE, "model_unavailable");
    };

    let outcome = tokio::task::spawn_blocking(move || engine.embed(&image)).await;
    match outcome {
        Ok(Ok(result)) => (
            StatusCode::OK,
            Json(json!({
                "embedding": result.embedding,
                "model_version": result.model_version,
                "quality_score": result.quality_score,
                "spoof_score": result.spoof_score,
                "is_spoof": result.is_spoof,
                "face_count": result.face_count,
                "bbox": result.bbox,
                "landmarks": result.landmarks,
                "inference_ms": result.inference_ms,
            })),
        )
            .into_response(),
        Ok(Err(PipelineError::NoFace)) => (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({
                "error": "no_face",
                "face_count": 0,
            })),
        )
            .into_response(),
        Ok(Err(PipelineError::MultiFace { face_count })) => (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({
                "error": "multi_face",
                "face_count": face_count,
            })),
        )
            .into_response(),
        Ok(Err(PipelineError::LowQuality { quality_score })) => (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({
                "error": "low_quality",
                "quality_score": quality_score,
            })),
        )
            .into_response(),
        Ok(Err(PipelineError::InferenceFailed)) | Err(_) => {
            error(StatusCode::SERVICE_UNAVAILABLE, "inference_failed")
        }
    }
}

fn content_length(headers: &HeaderMap) -> Option<u64> {
    headers
        .get(header::CONTENT_LENGTH)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse().ok())
}

fn multipart_error(status: StatusCode) -> Response {
    match status {
        StatusCode::PAYLOAD_TOO_LARGE => error(status, "payload_too_large"),
        _ => error(StatusCode::BAD_REQUEST, "invalid_multipart"),
    }
}

fn error(status: StatusCode, code: &'static str) -> Response {
    (status, Json(json!({ "error": code }))).into_response()
}

fn authorized(headers: &HeaderMap, expected: &str) -> bool {
    let Some(value) = headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
    else {
        return false;
    };
    let Some(token) = value.strip_prefix("Bearer ") else {
        return false;
    };

    constant_time_eq(token.as_bytes(), expected.as_bytes())
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn parse_pad_threshold() -> Option<f32> {
    std::env::var(PAD_THRESHOLD_ENV)
        .ok()
        .and_then(|v| v.trim().parse::<f32>().ok())
        .filter(|v| v.is_finite() && (0.0..=1.0).contains(v))
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let token = std::env::var(SERVICE_TOKEN_ENV)
        .ok()
        .filter(|token| !token.trim().is_empty())
        .unwrap_or_else(|| panic!("{SERVICE_TOKEN_ENV} is required and must not be empty"));

    let model_version = std::env::var(MODEL_VERSION_ENV)
        .ok()
        .filter(|version| !version.trim().is_empty())
        .unwrap_or_else(|| models::DEFAULT_MODEL_VERSION.to_string());
    let models_dir =
        std::env::var(MODELS_DIR_ENV).unwrap_or_else(|_| DEFAULT_MODELS_DIR.to_string());
    let pad_threshold = parse_pad_threshold();
    let (models, engine) = load_runtime(Path::new(&models_dir), &model_version, pad_threshold);

    if models.loaded {
        tracing::info!(version = %models.version, "biometric ONNX sessions verified and loaded");
    } else {
        tracing::warn!(
            version = %models.version,
            detection = models.detection,
            recognition = models.recognition,
            pad = models.pad,
            "model inventory incomplete or failed to load; inference stays fail-closed"
        );
    }

    let port = std::env::var("BIOMETRIC_PORT").unwrap_or_else(|_| "9001".to_string());
    let addr: SocketAddr = format!("0.0.0.0:{port}")
        .parse()
        .expect("valid BIOMETRIC_PORT");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("bind biometric listener");
    tracing::info!(%addr, "biometric service listening");
    axum::serve(listener, app(token, models, engine))
        .await
        .expect("serve biometric");
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request as HttpRequest;
    use http_body_util::BodyExt;
    use image::{ImageBuffer, Rgb};
    use tower::ServiceExt;

    const BOUNDARY: &str = "tatap-bio-boundary";

    fn app_with_unloaded_models() -> Router {
        app(
            "test-token",
            ModelHealth::unavailable(models::DEFAULT_MODEL_VERSION, models::MISSING_MANIFEST),
            None,
        )
    }

    async fn body_json(response: axum::response::Response) -> Value {
        let body = response.into_body().collect().await.unwrap().to_bytes();
        serde_json::from_slice(&body).unwrap()
    }

    fn jpeg(width: u32, height: u32) -> Vec<u8> {
        let image = ImageBuffer::from_pixel(width, height, Rgb([120u8, 120, 120]));
        let mut bytes = Vec::new();
        let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, 80);
        encoder.encode_image(&image).unwrap();
        bytes
    }

    fn multipart(field: &str, bytes: &[u8]) -> (String, Vec<u8>) {
        let mut body = Vec::new();
        body.extend_from_slice(
            format!(
                "--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"crop.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n"
            )
            .as_bytes(),
        );
        body.extend_from_slice(bytes);
        body.extend_from_slice(format!("\r\n--{BOUNDARY}--\r\n").as_bytes());
        (format!("multipart/form-data; boundary={BOUNDARY}"), body)
    }

    fn embed_request(content_type: &str, body: Vec<u8>) -> HttpRequest<Body> {
        HttpRequest::post("/v1/embed")
            .header(header::CONTENT_TYPE, content_type)
            .body(Body::from(body))
            .unwrap()
    }

    fn authorized_embed(content_type: &str, body: Vec<u8>) -> HttpRequest<Body> {
        HttpRequest::post("/v1/embed")
            .header(header::AUTHORIZATION, "Bearer test-token")
            .header(header::CONTENT_TYPE, content_type)
            .body(Body::from(body))
            .unwrap()
    }

    #[tokio::test]
    async fn health_reports_version_and_unloaded_model() {
        let response = app_with_unloaded_models()
            .oneshot(HttpRequest::get("/health").body(Body::empty()).unwrap())
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        let json = body_json(response).await;
        assert_eq!(json["status"], "ok");
        assert_eq!(json["service"], "biometric");
        assert_eq!(json["version"], env!("CARGO_PKG_VERSION"));
        assert_eq!(json["model"]["loaded"], false);
        assert_eq!(json["model"]["version"], models::DEFAULT_MODEL_VERSION);
        assert_eq!(
            json["model"]["artifacts"]["detection"],
            models::MISSING_MANIFEST
        );
        assert_eq!(
            json["model"]["artifacts"]["recognition"],
            models::MISSING_MANIFEST
        );
        assert_eq!(json["model"]["artifacts"]["pad"], models::MISSING_MANIFEST);
    }

    #[tokio::test]
    async fn embed_without_token_is_unauthorized() {
        let response = app_with_unloaded_models()
            .oneshot(HttpRequest::post("/v1/embed").body(Body::empty()).unwrap())
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(
            response.headers().get(header::WWW_AUTHENTICATE).unwrap(),
            "Bearer"
        );
        assert_eq!(body_json(response).await["error"], "unauthorized");
    }

    #[tokio::test]
    async fn embed_with_wrong_token_is_unauthorized() {
        let response = app_with_unloaded_models()
            .oneshot(
                HttpRequest::post("/v1/embed")
                    .header(header::AUTHORIZATION, "Bearer other-token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn auth_precedes_body_parsing() {
        let response = app_with_unloaded_models()
            .oneshot(embed_request("application/json", b"not multipart".to_vec()))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn valid_crop_fails_closed_without_model() {
        let (content_type, body) = multipart("face_crop", &jpeg(256, 256));
        let response = app_with_unloaded_models()
            .oneshot(authorized_embed(&content_type, body))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(body_json(response).await["error"], "model_unavailable");
    }

    #[tokio::test]
    async fn embed_rejects_non_multipart_body() {
        let response = app_with_unloaded_models()
            .oneshot(authorized_embed("application/json", b"{}".to_vec()))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNSUPPORTED_MEDIA_TYPE);
        assert_eq!(body_json(response).await["error"], "unsupported_media_type");
    }

    #[tokio::test]
    async fn embed_rejects_missing_face_crop_field() {
        let (content_type, body) = multipart("direction", b"IN");
        let response = app_with_unloaded_models()
            .oneshot(authorized_embed(&content_type, body))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(body_json(response).await["error"], "missing_face_crop");
    }

    #[tokio::test]
    async fn embed_rejects_wrong_dimensions() {
        let (content_type, body) = multipart("face_crop", &jpeg(255, 256));
        let response = app_with_unloaded_models()
            .oneshot(authorized_embed(&content_type, body))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(body_json(response).await["error"], "invalid_dimensions");
    }

    #[tokio::test]
    async fn embed_rejects_oversized_crop() {
        let mut crop = jpeg(256, 256);
        crop.resize(crop::MAX_CROP_BYTES + 1, 0);
        let (content_type, body) = multipart("face_crop", &crop);
        let response = app_with_unloaded_models()
            .oneshot(authorized_embed(&content_type, body))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
        assert_eq!(body_json(response).await["error"], "payload_too_large");
    }

    #[tokio::test]
    async fn embed_rejects_request_over_body_limit() {
        let (content_type, mut body) = multipart("face_crop", &jpeg(256, 256));
        body.resize(MAX_REQUEST_BYTES + 1, 0);
        let response = app_with_unloaded_models()
            .oneshot(authorized_embed(&content_type, body))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
        assert_eq!(body_json(response).await["error"], "payload_too_large");
    }

    #[tokio::test]
    async fn embed_rejects_malformed_multipart() {
        let response = app_with_unloaded_models()
            .oneshot(authorized_embed(
                "multipart/form-data; boundary=nope",
                b"garbage".to_vec(),
            ))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        assert_eq!(body_json(response).await["error"], "invalid_multipart");
    }

    fn workspace_models_dir() -> std::path::PathBuf {
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../models")
    }

    fn fixture_bytes(name: &str) -> Vec<u8> {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures")
            .join(name);
        std::fs::read(&path).unwrap_or_else(|e| panic!("missing fixture {}: {e}", path.display()))
    }

    fn app_with_real_models() -> Option<Router> {
        let dir = workspace_models_dir();
        if !dir.join("face_detection_yunet_2023mar.onnx").exists()
            || !dir.join("face_recognition_sface_2021dec.onnx").exists()
            || !dir.join("minifasnet_v2.onnx").exists()
        {
            return None;
        }
        let (health, engine) = load_runtime(&dir, models::DEFAULT_MODEL_VERSION, None);
        assert!(
            health.loaded && engine.is_some(),
            "expected real models in {} to load cleanly, got {health:?}",
            dir.display()
        );
        Some(app("test-token", health, engine))
    }

    fn extract_embedding(json: &Value) -> Vec<f32> {
        json["embedding"]
            .as_array()
            .expect("embedding array")
            .iter()
            .map(|v| v.as_f64().expect("float") as f32)
            .collect()
    }

    fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
        assert_eq!(a.len(), b.len());
        a.iter().zip(b).map(|(x, y)| x * y).sum()
    }

    fn l2_norm(v: &[f32]) -> f32 {
        v.iter().map(|x| x * x).sum::<f32>().sqrt()
    }

    #[tokio::test]
    async fn corrupted_onnx_bytes_fail_closed_even_when_manifest_matches() {
        use sha2::{Digest, Sha256};

        let dir =
            std::env::temp_dir().join(format!("tatap-bio-corrupt-onnx-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let bogus = b"not-a-valid-onnx-protobuf".to_vec();
        let digest = hex::encode(Sha256::digest(&bogus));
        std::fs::write(dir.join("det.onnx"), &bogus).unwrap();
        std::fs::write(dir.join("rec.onnx"), &bogus).unwrap();
        std::fs::write(dir.join("pad.onnx"), &bogus).unwrap();
        let manifest = json!({
            "model_version": "sface-2021dec",
            "artifacts": {
                "detection": { "file": "det.onnx", "sha256": digest, "license": "MIT", "source": "test" },
                "recognition": { "file": "rec.onnx", "sha256": digest, "license": "Apache-2.0", "source": "test" },
                "pad": { "file": "pad.onnx", "sha256": digest, "license": "Apache-2.0", "source": "test" }
            }
        });
        std::fs::write(dir.join(models::MANIFEST_FILE), manifest.to_string()).unwrap();

        let (health, engine) = load_runtime(&dir, models::DEFAULT_MODEL_VERSION, None);
        let _ = std::fs::remove_dir_all(&dir);

        assert!(!health.loaded);
        assert!(engine.is_none());
        assert_eq!(health.detection, models::LOAD_FAILED);
        assert_eq!(health.recognition, models::LOAD_FAILED);
        assert_eq!(health.pad, models::LOAD_FAILED);

        let router = app("test-token", health, engine);
        let (ct, body) = multipart("face_crop", &jpeg(256, 256));
        let response = router.oneshot(authorized_embed(&ct, body)).await.unwrap();
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(body_json(response).await["error"], "model_unavailable");
    }

    #[tokio::test]
    async fn real_onnx_health_and_live_face_embedding_pipeline() {
        let Some(router) = app_with_real_models() else {
            eprintln!("skipping real ONNX test: models not downloaded");
            return;
        };

        // 1. /health reports loaded=true for all three verified artifacts
        let health_resp = router
            .clone()
            .oneshot(HttpRequest::get("/health").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(health_resp.status(), StatusCode::OK);
        let health_json = body_json(health_resp).await;
        assert_eq!(health_json["model"]["loaded"], true);
        assert_eq!(health_json["model"]["version"], "sface-2021dec");
        assert_eq!(
            health_json["model"]["artifacts"]["detection"],
            models::READY
        );
        assert_eq!(
            health_json["model"]["artifacts"]["recognition"],
            models::READY
        );
        assert_eq!(health_json["model"]["artifacts"]["pad"], models::READY);

        // 2. Real live face inference
        let (ct1, body1) = multipart("face_crop", &fixture_bytes("live_face.jpg"));
        let resp1 = router
            .clone()
            .oneshot(authorized_embed(&ct1, body1))
            .await
            .unwrap();
        assert_eq!(resp1.status(), StatusCode::OK);
        let json1 = body_json(resp1).await;
        eprintln!(
            "live_face => quality={}, spoof={}, is_spoof={}, bbox={}, ms={}",
            json1["quality_score"],
            json1["spoof_score"],
            json1["is_spoof"],
            json1["bbox"],
            json1["inference_ms"]
        );

        let emb1 = extract_embedding(&json1);
        assert_eq!(emb1.len(), pipeline::EMBEDDING_DIM);
        assert!((l2_norm(&emb1) - 1.0).abs() < 1e-4);
        assert_eq!(json1["model_version"], "sface-2021dec");
        assert_eq!(json1["face_count"], 1);
        assert_eq!(json1["is_spoof"], false);
        assert!(json1["spoof_score"].as_f64().unwrap() < 0.5);
        assert!(json1["quality_score"].as_f64().unwrap() > 0.4);
        assert_eq!(json1["bbox"].as_array().unwrap().len(), 4);
        assert_eq!(json1["landmarks"].as_array().unwrap().len(), 5);

        // 3. Deterministic repeat + shifted crop self-similarity > 0.95
        let (ct1_repeat, body1_repeat) = multipart("face_crop", &fixture_bytes("live_face.jpg"));
        let resp1_repeat = router
            .clone()
            .oneshot(authorized_embed(&ct1_repeat, body1_repeat))
            .await
            .unwrap();
        assert_eq!(resp1_repeat.status(), StatusCode::OK);
        let emb1_repeat = extract_embedding(&body_json(resp1_repeat).await);
        let sim_exact = cosine_similarity(&emb1, &emb1_repeat);
        assert!(
            sim_exact > 0.9999,
            "expected deterministic self-sim, got {sim_exact}"
        );

        let (ct2, body2) = multipart("face_crop", &fixture_bytes("live_face_shifted.jpg"));
        let resp2 = router
            .clone()
            .oneshot(authorized_embed(&ct2, body2))
            .await
            .unwrap();
        assert_eq!(resp2.status(), StatusCode::OK);
        let emb2 = extract_embedding(&body_json(resp2).await);
        let sim_shifted = cosine_similarity(&emb1, &emb2);
        eprintln!("shifted crop cosine self-similarity = {sim_shifted:.4}");
        assert!(
            sim_shifted > 0.95,
            "expected shifted self-similarity > 0.95, got {sim_shifted}"
        );

        // 4. Different person + spoof samples
        let (ct_spoof, body_spoof) = multipart("face_crop", &fixture_bytes("spoof_face.jpg"));
        let resp_spoof = router
            .clone()
            .oneshot(authorized_embed(&ct_spoof, body_spoof))
            .await
            .unwrap();
        assert_eq!(resp_spoof.status(), StatusCode::OK);
        let json_spoof = body_json(resp_spoof).await;
        eprintln!(
            "spoof_face => quality={}, spoof={}, is_spoof={}, bbox={}",
            json_spoof["quality_score"],
            json_spoof["spoof_score"],
            json_spoof["is_spoof"],
            json_spoof["bbox"]
        );
        let emb_spoof = extract_embedding(&json_spoof);
        let sim_diff = cosine_similarity(&emb1, &emb_spoof);
        eprintln!("different-identity cosine similarity = {sim_diff:.4}");
        assert!(
            sim_diff < 0.40,
            "expected different identity similarity < 0.40, got {sim_diff}"
        );
        assert_eq!(
            json_spoof["is_spoof"], true,
            "expected printed/photo spoof to be flagged as spoof"
        );
        assert!(json_spoof["spoof_score"].as_f64().unwrap() >= 0.5);

        let (ct_tablet, body_tablet) = multipart("face_crop", &fixture_bytes("other_face.jpg"));
        let resp_tablet = router
            .clone()
            .oneshot(authorized_embed(&ct_tablet, body_tablet))
            .await
            .unwrap();
        assert_eq!(resp_tablet.status(), StatusCode::OK);
        let json_tablet = body_json(resp_tablet).await;
        eprintln!(
            "tablet_replay => quality={}, spoof={}, is_spoof={}, bbox={}",
            json_tablet["quality_score"],
            json_tablet["spoof_score"],
            json_tablet["is_spoof"],
            json_tablet["bbox"]
        );
        assert_eq!(
            json_tablet["is_spoof"], true,
            "expected tablet replay attack to be flagged as spoof"
        );
        assert!(json_tablet["spoof_score"].as_f64().unwrap() >= 0.5);

        // 5. Blank/solid image -> 422 no_face
        let (ct_blank, body_blank) = multipart("face_crop", &jpeg(256, 256));
        let resp_blank = router
            .clone()
            .oneshot(authorized_embed(&ct_blank, body_blank))
            .await
            .unwrap();
        assert_eq!(resp_blank.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let json_blank = body_json(resp_blank).await;
        assert_eq!(json_blank["error"], "no_face");
        assert_eq!(json_blank["face_count"], 0);

        // 6. Two faces -> 422 multi_face
        let (ct_two, body_two) = multipart("face_crop", &fixture_bytes("two_faces.jpg"));
        let resp_two = router
            .clone()
            .oneshot(authorized_embed(&ct_two, body_two))
            .await
            .unwrap();
        assert_eq!(resp_two.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let json_two = body_json(resp_two).await;
        assert_eq!(json_two["error"], "multi_face");
        assert_eq!(json_two["face_count"], 2);

        // 7. Severely darkened face -> 422 low_quality
        let mut dark_img = image::load_from_memory(&fixture_bytes("live_face.jpg"))
            .unwrap()
            .to_rgb8();
        for px in dark_img.pixels_mut() {
            px.0 = [px.0[0] / 7, px.0[1] / 7, px.0[2] / 7];
        }
        let mut dark_jpeg = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut dark_jpeg, 80)
            .encode_image(&dark_img)
            .unwrap();
        let (ct_dark, body_dark) = multipart("face_crop", &dark_jpeg);
        let resp_dark = router
            .oneshot(authorized_embed(&ct_dark, body_dark))
            .await
            .unwrap();
        assert_eq!(resp_dark.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let json_dark = body_json(resp_dark).await;
        eprintln!("dark_face => {json_dark}");
        assert_eq!(json_dark["error"], "low_quality");
        assert!(json_dark["quality_score"].as_f64().is_some());
    }

    #[tokio::test]
    async fn real_onnx_works_with_calibrated_json_passive_pad_manifest() {
        use sha2::{Digest, Sha256};

        let models_dir = workspace_models_dir();
        let yunet_path = models_dir.join("face_detection_yunet_2023mar.onnx");
        let sface_path = models_dir.join("face_recognition_sface_2021dec.onnx");
        if !yunet_path.exists() || !sface_path.exists() {
            return;
        }

        let dir =
            std::env::temp_dir().join(format!("tatap-bio-passive-pad-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let yunet_bytes = std::fs::read(&yunet_path).unwrap();
        let sface_bytes = std::fs::read(&sface_path).unwrap();
        let pad_json = serde_json::to_vec(&json!({
            "spoof_threshold": 0.50,
            "moire_weight": 0.25,
            "specular_weight": 0.15,
            "gamut_weight": 0.25,
            "border_weight": 0.20,
            "flatness_weight": 0.15
        }))
        .unwrap();

        std::fs::write(dir.join("yunet.onnx"), &yunet_bytes).unwrap();
        std::fs::write(dir.join("sface.onnx"), &sface_bytes).unwrap();
        std::fs::write(dir.join("passive_pad_v1.json"), &pad_json).unwrap();
        let manifest = json!({
            "model_version": "sface-2021dec",
            "artifacts": {
                "detection": {
                    "file": "yunet.onnx",
                    "sha256": hex::encode(Sha256::digest(&yunet_bytes)),
                    "license": "MIT",
                    "source": "opencv_zoo"
                },
                "recognition": {
                    "file": "sface.onnx",
                    "sha256": hex::encode(Sha256::digest(&sface_bytes)),
                    "license": "Apache-2.0",
                    "source": "opencv_zoo"
                },
                "pad": {
                    "file": "passive_pad_v1.json",
                    "sha256": hex::encode(Sha256::digest(&pad_json)),
                    "license": "Apache-2.0",
                    "source": "tatap-calibrated-passive-pad"
                }
            }
        });
        std::fs::write(dir.join(models::MANIFEST_FILE), manifest.to_string()).unwrap();

        let (health, engine) = load_runtime(&dir, models::DEFAULT_MODEL_VERSION, None);
        let _ = std::fs::remove_dir_all(&dir);

        assert!(health.loaded && engine.is_some());
        let router = app("test-token", health, engine);
        let (ct, body) = multipart("face_crop", &fixture_bytes("live_face.jpg"));
        let resp = router.oneshot(authorized_embed(&ct, body)).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let json = body_json(resp).await;
        assert_eq!(json["is_spoof"], false);
        assert_eq!(extract_embedding(&json).len(), pipeline::EMBEDDING_DIM);
    }
}
