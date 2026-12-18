# ZeroOS — common development tasks.
#
# Requires Node.js 20+, npm, and a Rust toolchain with clippy and rustfmt.

.PHONY: help install dev build build-linux test test-rust test-ui lint fmt check clean

help:
	@echo "ZeroOS targets:"
	@echo "  make install     Install npm dependencies from the lockfile"
	@echo "  make dev         Run the desktop app with hot reload"
	@echo "  make build       Build the release app for the current OS"
	@echo "  make build-linux Build Linux AppImage, deb, and rpm packages"
	@echo "  make test        Run Rust unit tests and headless UI tests"
	@echo "  make test-rust   Run Rust unit tests"
	@echo "  make test-ui     Run the Playwright UI suite"
	@echo "  make lint        Check Rust formatting and run Clippy"
	@echo "  make fmt         Format Rust code"
	@echo "  make check       Run lint and every test"
	@echo "  make clean       Remove build output"

install:
	npm ci

dev:
	npm run dev

build:
	npm run build

build-linux:
	npm run build:linux

test: test-rust test-ui

test-rust:
	cd src-tauri && cargo test

test-ui:
	npm run test:ui

lint:
	cd src-tauri && cargo fmt --all -- --check
	cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings

fmt:
	cd src-tauri && cargo fmt --all

check: lint test

clean:
	cd src-tauri && cargo clean
	rm -rf src-tauri/target test-results playwright-report
