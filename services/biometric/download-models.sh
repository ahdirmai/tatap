#!/usr/bin/env bash
# Download and verify approved open-licensed ONNX models for TATAP Biometric Service.
# Usage: ./download-models.sh [target_models_dir]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_MODELS_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)/models"
MODELS_DIR="${1:-${DEFAULT_MODELS_DIR}}"

mkdir -p "${MODELS_DIR}"

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    echo "error: neither sha256sum nor shasum found" >&2
    exit 1
  fi
}

fetch_and_verify() {
  local filename="$1"
  local url="$2"
  local expected_sha="$3"
  local dest="${MODELS_DIR}/${filename}"

  if [[ -f "${dest}" ]]; then
    local existing_sha
    existing_sha="$(sha256_file "${dest}")"
    if [[ "${existing_sha}" == "${expected_sha}" ]]; then
      echo "[ok] ${filename} already present and verified (${expected_sha:0:12}...)"
      return 0
    fi
    echo "[warn] ${filename} checksum mismatch (${existing_sha}); re-downloading"
  fi

  local tmp="${dest}.tmp.$$"
  trap 'rm -f "${tmp}"' RETURN
  echo "[fetch] ${filename} <- ${url}"
  curl -fsSL --retry 3 --retry-delay 2 -o "${tmp}" "${url}"

  local actual_sha
  actual_sha="$(sha256_file "${tmp}")"
  if [[ "${actual_sha}" != "${expected_sha}" ]]; then
    echo "error: SHA-256 mismatch for ${filename}" >&2
    echo "  expected: ${expected_sha}" >&2
    echo "  actual:   ${actual_sha}" >&2
    exit 1
  fi

  mv -f "${tmp}" "${dest}"
  echo "[ok] ${filename} verified (${actual_sha:0:12}...)"
}

# 1. YuNet face detector (MIT license, OpenCV Zoo)
fetch_and_verify \
  "face_detection_yunet_2023mar.onnx" \
  "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx" \
  "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"

# 2. SFace 128-d face recognizer (Apache-2.0 license, OpenCV Zoo)
fetch_and_verify \
  "face_recognition_sface_2021dec.onnx" \
  "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx" \
  "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79"

# 3. MiniFASNet-V2 passive PAD / anti-spoofing (Apache-2.0 license, Silent-Face-Anti-Spoofing)
fetch_and_verify \
  "minifasnet_v2.onnx" \
  "https://huggingface.co/garciafido/minifasnet-v2-anti-spoofing-onnx/resolve/main/minifasnet_v2.onnx" \
  "d7b3cd9ba8a7ceb13baa8c4720902e27ca3112eff52f926c08804af6b6eecc7b"

echo "All biometric models downloaded and verified in ${MODELS_DIR}"
