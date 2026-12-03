#!/usr/bin/env bash
# Run the same checks as the CI workflow on a local Linux machine.
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Rust formatting"
(cd src-tauri && cargo fmt --all -- --check)

echo "==> Clippy"
(cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings)

echo "==> Rust unit tests"
(cd src-tauri && cargo test)

echo "==> Headless UI tests"
npm run test:ui

echo "All checks passed."
