# Silence recipe command echo globally (same effect as prefixing every line with '@').
.SILENT:

# Load .env so `make prod` (node build) sees runtime PUBLIC_* variables.
ifneq (,$(wildcard ./.env))
    include .env
    export
endif

# Default target
.PHONY: all
all: setup dev

# ------------------------------------------------------------------------------
# Environment Setup
# ------------------------------------------------------------------------------

.PHONY: setup
setup:
	pnpm install
	pnpm exec playwright install chromium

# ------------------------------------------------------------------------------
# Running the Application
# ------------------------------------------------------------------------------

.PHONY: dev
dev:
	pnpm dev

.PHONY: build
build:
	pnpm build

.PHONY: prod
prod: build
	ORIGIN=$${ORIGIN:-http://localhost:3000} pnpm start

# ------------------------------------------------------------------------------
# Checks & Testing
# ------------------------------------------------------------------------------

.PHONY: check
check:
	pnpm check

.PHONY: lint
lint:
	pnpm lint

.PHONY: format
format:
	pnpm format

.PHONY: test
test:
	pnpm test:unit

.PHONY: test-e2e
test-e2e:
	pnpm test:e2e

.PHONY: commit-amend
commit-amend:
	./scripts/commit-amend.sh

# ------------------------------------------------------------------------------
# Docker
# ------------------------------------------------------------------------------

.PHONY: docker-prod
docker-prod:
	docker network create web 2>/dev/null || true
	docker compose -f docker-compose.prod.yml down
	docker compose -f docker-compose.prod.yml up --build -d
