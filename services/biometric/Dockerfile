# syntax=docker/dockerfile:1
# ONNX Runtime 1.31 prebuilt static binaries (downloaded by ort-sys) reference
# std::__cxx11::basic_string::_M_replace_cold, exported from GLIBCXX_3.4.31.
# Debian bookworm ships GCC 12 (GLIBCXX 3.4.30), so both stages must be trixie (GCC 14).
FROM rust:1.99.0-trixie AS build

WORKDIR /src

# Static ORT archives are compiled against libstdc++, which rust-lld does not
# pull in automatically on linux-gnu.
ENV RUSTFLAGS="-C link-arg=-lstdc++"

COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release --locked

FROM debian:trixie-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl libstdc++6 libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/models

COPY --from=build /src/target/release/tatap-biometric /usr/local/bin/tatap-biometric
COPY download-models.sh /usr/local/bin/download-models.sh
RUN chmod +x /usr/local/bin/download-models.sh

EXPOSE 9001
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
    CMD curl -fsS http://127.0.0.1:9001/health || exit 1

CMD ["/usr/local/bin/tatap-biometric"]
