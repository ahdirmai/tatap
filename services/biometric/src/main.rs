mod crop;
mod models;

use axum::{
    extract::{DefaultBodyLimit, FromRequest, Multipart, Request, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use models::ModelHealth;
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;
use tokio::sync::Semaphore;
use tracing_subscriber::EnvFilter;

const SERVICE_TOKEN_ENV: &str = "BIOMETRIC_SERVICE_TOKEN";
const MODEL_VERSION_ENV: &str = "FACE_MODEL_VERSION";
const MODELS_DIR_ENV: &str = "BIOMETRIC_MODELS_DIR";
const DEFAULT_MODELS_DIR: &str = "/app/models";

/// Multipart envelope overhead on top of the 40 KB crop ceiling.
const MAX_REQUEST_BYTES: usize = crop::MAX_CROP_BYTES + 8 * 1024;
/// 05 §8: biometric inference concurrency is capped at 2.
const MAX_CONCURRENT_INFERENCE: usize = 2;

#[derive(Clone)]
struct AppState {
    token: String,
    models: ModelHealth,
    inference: Arc<Semaphore>,
}

fn app(token: impl Into<String>, models: ModelHealth) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/v1/embed", post(embed))
        .layer(DefaultBodyLimit::max(MAX_REQUEST_BYTES))
        .with_state(AppState {
            token: token.into(),
            models,
            inference: Arc::new(Semaphore::new(MAX_CONCURRENT_INFERENCE)),
        })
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

    // ponytail: internal envelope follows ADR-002's multipart option and reuses the
    // `face_crop` field name from 03 §4.3. Lead must pin the envelope before a
    // Laravel client is written; JSON/base64 is the alternative.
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
    if let Err(err) = crop::validate_crop(Some(crop::JPEG_CONTENT_TYPE), &bytes) {
        let status = match err {
            crop::CropError::TooLarge => StatusCode::PAYLOAD_TOO_LARGE,
            crop::CropError::UnsupportedMediaType => StatusCode::UNSUPPORTED_MEDIA_TYPE,
            _ => StatusCode::UNPROCESSABLE_ENTITY,
        };
        return error(status, err.code());
    }

    // BIO-03 owns detection/alignment/embedding/PAD. Until the verified inventory
    // and inference pipeline exist, stay fail-closed instead of fabricating output.
    let _permit = state
        .inference
        .acquire()
        .await
        .expect("inference semaphore is never closed");
    error(StatusCode::SERVICE_UNAVAILABLE, "model_unavailable")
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
    let models = models::inspect(Path::new(&models_dir), &model_version);

    if models.loaded {
        tracing::info!(version = %models.version, "model inventory verified");
    } else {
        tracing::warn!(
            version = %models.version,
            detection = models.detection,
            recognition = models.recognition,
            pad = models.pad,
            "model inventory incomplete; inference stays fail-closed"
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
    axum::serve(listener, app(token, models))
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
}
