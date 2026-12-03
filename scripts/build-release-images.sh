#!/usr/bin/env bash
# Build release images as OCI archives with SBOM + provenance attestations.
# No registry push, no tag: emit the platform manifest digest for digest pinning
# (05 §5.3). CI runs this on linux/amd64; local arm64 runs are developer-only.
set -euo pipefail
cd "$(dirname "$0")/.."

platform="${TARGET_PLATFORM:-linux/amd64}"
out="${RELEASE_OUT:-dist/release-images}"
arch="${platform#*/}"
mkdir -p "$out"

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}

build() {
  local name="$1" context="$2" dockerfile="$3"
  local stem="${name}-${platform//\//-}"
  local archive="$out/${stem}.oci.tar" digest_file="$out/${stem}.digest"
  local index_digest image_digest archive_digest

  docker buildx build --platform "$platform" --sbom=true --provenance=true \
    --file "$dockerfile" --output "type=oci,dest=$archive" "$context"

  index_digest="$(tar -xOf "$archive" index.json | jq -r '.manifests[0].digest')"
  image_digest="$(
    tar -xOf "$archive" "blobs/sha256/${index_digest#sha256:}" \
      | jq -r --arg arch "$arch" '
          .manifests[]
          | select((.platform.architecture // "") == $arch)
          | select((.annotations["vnd.docker.reference.type"] // "") == "")
          | .digest' \
      | head -n1
  )"
  if [ -z "$image_digest" ] || [ "$image_digest" = "null" ]; then
    echo "FAIL: no $arch manifest in $archive" >&2
    exit 1
  fi

  archive_digest="$(sha256 "$archive")"
  printf '%s %s %s %s\n' "$name" "$platform" "$image_digest" "$archive_digest" \
    | tee "$digest_file"
}

build tatap-app . Dockerfile
build tatap-biometric services/biometric services/biometric/Dockerfile

echo "SBOM/provenance attestations are inside each OCI archive; nothing was pushed."
