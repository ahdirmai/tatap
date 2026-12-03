use axum::{
    extract::State,
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde_json::{json, Value};
use std::net::SocketAddr;
use tracing_subscriber::EnvFilter;

const SERVICE_TOKEN_ENV: &str = "BIOMETRIC_SERVICE_TOKEN";
const MODEL_VERSION_ENV: &str = "FACE_MODEL_VERSION";

#[derive(Clone)]
struct AppState {
    token: String,
}

fn app(token: impl Into<String>) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/v1/embed", post(embed))
        .with_state(AppState {
            token: token.into(),
        })
}

async fn health() -> Json<Value> {
    Json(json!({
        "status": "ok",
        "service": "biometric",
        "version": env!("CARGO_PKG_VERSION"),
        "model": {
            // BIO-01 sets this once the ONNX session is loaded; readiness requires true.
            "loaded": false,
            "version": std::env::var(MODEL_VERSION_ENV).ok(),
        }
    }))
}

async fn embed(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if !authorized(&headers, &state.token) {
        let mut response = (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "unauthorized" })),
        )
            .into_response();
        response
            .headers_mut()
            .insert(header::WWW_AUTHENTICATE, HeaderValue::from_static("Bearer"));
        return response;
    }

    // ponytail: inference belongs to BIO-01. Fail closed instead of fabricating an embedding.
    (
        StatusCode::SERVICE_UNAVAILABLE,
        Json(json!({ "error": "model_unavailable" })),
    )
        .into_response()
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

    let port = std::env::var("BIOMETRIC_PORT").unwrap_or_else(|_| "9001".to_string());
    let addr: SocketAddr = format!("0.0.0.0:{port}")
        .parse()
        .expect("valid BIOMETRIC_PORT");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("bind biometric listener");
    tracing::info!(%addr, "biometric service listening");
    axum::serve(listener, app(token))
        .await
        .expect("serve biometric");
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    async fn body_json(response: axum::response::Response) -> Value {
        let body = response.into_body().collect().await.unwrap().to_bytes();
        serde_json::from_slice(&body).unwrap()
    }

    #[tokio::test]
    async fn health_reports_version_and_unloaded_model() {
        let response = app("test-token")
            .oneshot(Request::get("/health").body(Body::empty()).unwrap())
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        let json = body_json(response).await;
        assert_eq!(json["status"], "ok");
        assert_eq!(json["service"], "biometric");
        assert_eq!(json["version"], env!("CARGO_PKG_VERSION"));
        assert_eq!(json["model"]["loaded"], false);
    }

    #[tokio::test]
    async fn embed_without_token_is_unauthorized() {
        let response = app("test-token")
            .oneshot(Request::post("/v1/embed").body(Body::empty()).unwrap())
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
        let response = app("test-token")
            .oneshot(
                Request::post("/v1/embed")
                    .header(header::AUTHORIZATION, "Bearer other-token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn embed_with_valid_token_reports_model_unavailable() {
        let response = app("test-token")
            .oneshot(
                Request::post("/v1/embed")
                    .header(header::AUTHORIZATION, "Bearer test-token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
        assert_eq!(body_json(response).await["error"], "model_unavailable");
    }
}
