# syntax=docker/dockerfile:1
FROM rust:1.99.0-alpine3.22 AS build

RUN apk add --no-cache musl-dev
WORKDIR /src

COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release --locked

FROM alpine:3.22

RUN apk add --no-cache ca-certificates curl
COPY --from=build /src/target/release/tatap-biometric /usr/local/bin/tatap-biometric

EXPOSE 9001
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
    CMD curl -fsS http://127.0.0.1:9001/health || exit 1

CMD ["/usr/local/bin/tatap-biometric"]
