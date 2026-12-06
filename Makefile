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

# Same steps as GitHub CI, on a clean copy of HEAD without .env.
.PHONY: ci
CI_DIR := $(or $(TMPDIR),/tmp)/my-sveltekit-ci

ci:
	rm -rf $(CI_DIR) && mkdir -p $(CI_DIR)
	git archive HEAD | tar -x -C $(CI_DIR)
	cd $(CI_DIR) && env -i HOME="$(HOME)" PATH="$(PATH)" CI=true \
		sh -c 'pnpm install --frozen-lockfile --prefer-offline && pnpm check && pnpm lint && pnpm test:unit && pnpm build'

.PHONY: test-e2e
test-e2e:
	pnpm test:e2e

.PHONY: commit-amend
commit-amend:
	./scripts/commit-amend.sh

# ------------------------------------------------------------------------------
# Docker
# ------------------------------------------------------------------------------

# Zero-downtime release: build, then swap the container once the new one is healthy.
.PHONY: deploy
deploy:
	docker network create web 2>/dev/null || true
	docker compose -f docker-compose.prod.yml build frontend
	scripts/rollout.sh frontend frontend 3000 -f docker-compose.prod.yml

.PHONY: docker-prod
docker-prod:
	docker network create web 2>/dev/null || true
	docker compose -f docker-compose.prod.yml down
	docker compose -f docker-compose.prod.yml up --build -d
