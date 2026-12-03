//! BIO-01: fail-closed model inventory.
//!
//! The service never bundles weights. Operators mount `models/` read-only with a
//! `manifest.json` that pins the approved artifact source, license, and SHA-256.
//! Anything absent, malformed, mismatched, or unapproved makes `loaded` false and
//! `/v1/embed` stays unavailable. Paths and raw errors never leave this module.

use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;

pub const MANIFEST_FILE: &str = "manifest.json";
pub const DEFAULT_MODEL_VERSION: &str = "sface-2021dec";

pub const READY: &str = "ready";
pub const MISSING_MANIFEST: &str = "missing_manifest";
pub const INVALID_MANIFEST: &str = "invalid_manifest";
pub const VERSION_MISMATCH: &str = "version_mismatch";
pub const MISSING_FILE: &str = "missing_file";
pub const UNREADABLE: &str = "unreadable";
pub const CHECKSUM_MISMATCH: &str = "checksum_mismatch";
pub const LOAD_FAILED: &str = "load_failed";

/// Safe readiness detail for `/health`: status codes only, never paths or secrets.
#[derive(Debug, Clone)]
pub struct ModelHealth {
    pub version: String,
    pub loaded: bool,
    pub detection: &'static str,
    pub recognition: &'static str,
    pub pad: &'static str,
}

impl ModelHealth {
    pub fn unavailable(version: impl Into<String>, status: &'static str) -> Self {
        Self {
            version: version.into(),
            loaded: false,
            detection: status,
            recognition: status,
            pad: status,
        }
    }
}

/// SHA-256-verified artifact payloads held in memory to prevent TOCTOU races
/// between manifest verification and ONNX Runtime session creation.
pub struct VerifiedArtifacts {
    pub detection_bytes: Vec<u8>,
    pub recognition_bytes: Vec<u8>,
    pub pad_file: String,
    pub pad_bytes: Vec<u8>,
}

/// Combined health report and optional verified bytes from a single disk scan.
pub struct VerifiedInventory {
    pub health: ModelHealth,
    pub artifacts: Option<VerifiedArtifacts>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    model_version: String,
    artifacts: Artifacts,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Artifacts {
    detection: Artifact,
    recognition: Artifact,
    pad: Artifact,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Artifact {
    file: String,
    sha256: String,
    license: String,
    source: String,
}

/// Inspect the mounted inventory once at startup. Missing artifacts are a normal,
/// reported state, not a crash: readiness and inference depend on `loaded`.
#[cfg_attr(not(test), allow(dead_code))]
pub fn inspect(models_dir: &Path, expected_version: &str) -> ModelHealth {
    load_verified(models_dir, expected_version).health
}

/// Inspect and read the mounted inventory once, verifying manifest schema,
/// `model_version`, and SHA-256 checksums for all three artifacts.
pub fn load_verified(models_dir: &Path, expected_version: &str) -> VerifiedInventory {
    let Ok(text) = fs::read_to_string(models_dir.join(MANIFEST_FILE)) else {
        return VerifiedInventory {
            health: ModelHealth::unavailable(expected_version, MISSING_MANIFEST),
            artifacts: None,
        };
    };
    let Ok(manifest) = serde_json::from_str::<Manifest>(&text) else {
        return VerifiedInventory {
            health: ModelHealth::unavailable(expected_version, INVALID_MANIFEST),
            artifacts: None,
        };
    };

    let version = manifest.model_version.clone();
    if version != expected_version {
        return VerifiedInventory {
            health: ModelHealth::unavailable(version, VERSION_MISMATCH),
            artifacts: None,
        };
    }

    let (detection, detection_bytes) =
        read_verified_artifact(models_dir, &manifest.artifacts.detection);
    let (recognition, recognition_bytes) =
        read_verified_artifact(models_dir, &manifest.artifacts.recognition);
    let (pad, pad_bytes) = read_verified_artifact(models_dir, &manifest.artifacts.pad);

    let loaded = detection == READY && recognition == READY && pad == READY;
    let artifacts = match (detection_bytes, recognition_bytes, pad_bytes) {
        (Some(detection_bytes), Some(recognition_bytes), Some(pad_bytes)) if loaded => {
            Some(VerifiedArtifacts {
                detection_bytes,
                recognition_bytes,
                pad_file: manifest.artifacts.pad.file,
                pad_bytes,
            })
        }
        _ => None,
    };

    VerifiedInventory {
        health: ModelHealth {
            version,
            loaded,
            detection,
            recognition,
            pad,
        },
        artifacts,
    }
}

fn read_verified_artifact(
    models_dir: &Path,
    artifact: &Artifact,
) -> (&'static str, Option<Vec<u8>>) {
    if !valid_metadata(artifact) {
        return (INVALID_MANIFEST, None);
    }

    let path = models_dir.join(&artifact.file);
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return (MISSING_FILE, None),
        Err(_) => return (UNREADABLE, None),
    };
    let digest = hex::encode(Sha256::digest(&bytes));
    if digest != artifact.sha256.to_ascii_lowercase() {
        return (CHECKSUM_MISMATCH, None);
    }

    (READY, Some(bytes))
}

fn valid_metadata(artifact: &Artifact) -> bool {
    let file = artifact.file.trim();
    let bare_name = !file.is_empty()
        && file != "."
        && file != ".."
        && !file.contains(['/', '\\'])
        && !file.chars().any(char::is_whitespace);
    let checksum =
        artifact.sha256.len() == 64 && artifact.sha256.chars().all(|c| c.is_ascii_hexdigit());

    bare_name
        && checksum
        && !artifact.license.trim().is_empty()
        && !artifact.source.trim().is_empty()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU32, Ordering};

    static SEQ: AtomicU32 = AtomicU32::new(0);

    struct TempModels(PathBuf);

    impl TempModels {
        fn new() -> Self {
            let dir = std::env::temp_dir().join(format!(
                "tatap-bio-models-{}-{}",
                std::process::id(),
                SEQ.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn dir(&self) -> &Path {
            &self.0
        }

        fn write(&self, name: &str, bytes: &[u8]) {
            fs::write(self.0.join(name), bytes).unwrap();
        }

        fn manifest(&self, version: &str, artifacts: serde_json::Value) {
            let manifest = json!({"model_version": version, "artifacts": artifacts});
            fs::write(
                self.0.join(MANIFEST_FILE),
                serde_json::to_vec(&manifest).unwrap(),
            )
            .unwrap();
        }
    }

    impl Drop for TempModels {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn digest(bytes: &[u8]) -> String {
        hex::encode(Sha256::digest(bytes))
    }

    fn valid_artifacts(detection: &[u8], recognition: &[u8], pad: &[u8]) -> serde_json::Value {
        json!({
            "detection": {
                "file": "face_detection_yunet_2023mar.onnx",
                "sha256": digest(detection),
                "license": "MIT",
                "source": "https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet"
            },
            "recognition": {
                "file": "face_recognition_sface_2021dec.onnx",
                "sha256": digest(recognition),
                "license": "Apache-2.0",
                "source": "https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface"
            },
            "pad": {
                "file": "pad.onnx",
                "sha256": digest(pad),
                "license": "commercial-approved",
                "source": "vendor-approved-artifact"
            }
        })
    }

    fn fixture() -> (TempModels, Vec<u8>, Vec<u8>, Vec<u8>) {
        let dir = TempModels::new();
        let detection = b"detection-weights".to_vec();
        let recognition = b"recognition-weights".to_vec();
        let pad = b"pad-weights".to_vec();
        dir.write("face_detection_yunet_2023mar.onnx", &detection);
        dir.write("face_recognition_sface_2021dec.onnx", &recognition);
        dir.write("pad.onnx", &pad);
        (dir, detection, recognition, pad)
    }

    #[test]
    fn complete_verified_inventory_loads() {
        let (dir, detection, recognition, pad) = fixture();
        dir.manifest(
            "sface-2021dec",
            valid_artifacts(&detection, &recognition, &pad),
        );

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(health.loaded);
        assert_eq!(health.version, "sface-2021dec");
        assert_eq!(health.detection, READY);
        assert_eq!(health.recognition, READY);
        assert_eq!(health.pad, READY);
    }

    #[test]
    fn missing_manifest_fails_closed() {
        let dir = TempModels::new();

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(!health.loaded);
        assert_eq!(health.detection, MISSING_MANIFEST);
        assert_eq!(health.recognition, MISSING_MANIFEST);
        assert_eq!(health.pad, MISSING_MANIFEST);
    }

    #[test]
    fn malformed_manifest_fails_closed() {
        let dir = TempModels::new();
        dir.write(MANIFEST_FILE, b"{ not json");

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(!health.loaded);
        assert_eq!(health.detection, INVALID_MANIFEST);
    }

    #[test]
    fn mixed_embedding_version_fails_closed() {
        let (dir, detection, recognition, pad) = fixture();
        dir.manifest(
            "sface-2023next",
            valid_artifacts(&detection, &recognition, &pad),
        );

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(!health.loaded);
        assert_eq!(health.detection, VERSION_MISMATCH);
        assert_eq!(health.recognition, VERSION_MISMATCH);
        assert_eq!(health.pad, VERSION_MISMATCH);
    }

    #[test]
    fn missing_pad_artifact_fails_closed() {
        let (dir, detection, recognition, pad) = fixture();
        fs::remove_file(dir.dir().join("pad.onnx")).unwrap();
        dir.manifest(
            "sface-2021dec",
            valid_artifacts(&detection, &recognition, &pad),
        );

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(!health.loaded);
        assert_eq!(health.detection, READY);
        assert_eq!(health.recognition, READY);
        assert_eq!(health.pad, MISSING_FILE);
    }

    #[test]
    fn checksum_mismatch_fails_closed() {
        let (dir, detection, recognition, pad) = fixture();
        let mut artifacts = valid_artifacts(&detection, &recognition, &pad);
        artifacts["recognition"]["sha256"] = json!(digest(b"different-bytes"));
        dir.manifest("sface-2021dec", artifacts);

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(!health.loaded);
        assert_eq!(health.detection, READY);
        assert_eq!(health.recognition, CHECKSUM_MISMATCH);
        assert_eq!(health.pad, READY);
    }

    #[test]
    fn unapproved_placeholder_checksum_fails_closed() {
        let (dir, detection, recognition, pad) = fixture();
        let mut artifacts = valid_artifacts(&detection, &recognition, &pad);
        artifacts["pad"]["sha256"] = json!("REPLACE_WITH_APPROVED_SHA256");
        dir.manifest("sface-2021dec", artifacts);

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(!health.loaded);
        assert_eq!(health.pad, INVALID_MANIFEST);
    }

    #[test]
    fn path_traversal_filename_is_rejected() {
        let (dir, detection, recognition, pad) = fixture();
        let mut artifacts = valid_artifacts(&detection, &recognition, &pad);
        artifacts["detection"]["file"] = json!("../outside.onnx");
        dir.manifest("sface-2021dec", artifacts);

        let health = inspect(dir.dir(), "sface-2021dec");

        assert!(!health.loaded);
        assert_eq!(health.detection, INVALID_MANIFEST);
    }
}
