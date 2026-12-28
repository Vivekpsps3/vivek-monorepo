SHELL := /bin/bash
SITE_IMAGE ?= personal-site:development
SITE_RELEASE ?= $(shell git rev-parse HEAD)
DEV_DATA := $(CURDIR)/.local/data
WEB_ROOT := $(CURDIR)/dist/web/browser
export PYTHONPATH := $(CURDIR)

.PHONY: help install init-db dev build build-frontends test test-fast test-backend test-frontend test-frontend-quick verify-fast test-suite-routes docker-build docker-up docker-down lint lint-python lint-web typecheck typecheck-python typecheck-web e2e lint-baseline coverage-pin db-upgrade db-revision db-check db-seed-dev db-validate-seeded
PYTHON ?= python3
PY := $(CURDIR)/.venv/bin/python
help:
	@echo 'One site, one SQLite database. See docs/OPERATIONS.md and docs/MIGRATIONS.md.'
	@echo 'make install; make build-frontends; make dev'
	@echo 'make test; make lint; make typecheck; make e2e'
	@echo 'make verify-fast (every gate once); make test-frontend-quick (Karma without coverage, not a gate)'
	@echo 'make docker-build; make test-suite-routes'
	@echo 'make db-revision MESSAGE="describe the change"; make db-upgrade; make db-check'
	@echo 'make db-seed-dev; make db-validate-seeded'
	@echo 'Quality gates: docs/QUALITY.md'

install:
	python3 -m venv .venv
	$(PY) -m pip install --require-hashes -r apps/server/requirements.lock
	$(PY) -m pip install --require-hashes -r requirements-dev.txt
	npm ci

init-db:
	@mkdir -p $(DEV_DATA)
	SITE_DATABASE_URL=sqlite:///$(DEV_DATA)/site.db $(PY) -m apps.server.migrations

db-upgrade: init-db

db-revision:
	@test -n "$(MESSAGE)" || { echo 'Usage: make db-revision MESSAGE="describe the change"' >&2; exit 1; }
	@mkdir -p $(DEV_DATA)
	SITE_DATABASE_URL=sqlite:///$(DEV_DATA)/site.db $(PY) -m apps.server.migrations revision --autogenerate -m "$(MESSAGE)"

db-check:
	$(PY) -m apps.server.migrations --check

db-seed-dev:
	$(PY) scripts/seed_dev_db.py --ensure-dev $(SEED_ARGS)

db-validate-seeded:
	bash scripts/validate-seeded-adoption.sh

dev: init-db
	SITE_DATABASE_URL=sqlite:///$(DEV_DATA)/site.db SITE_WEB_ROOT=$(WEB_ROOT) SESSION_COOKIE_SECURE=0 $(PY) -m uvicorn apps.server.main:production_app --factory --host 127.0.0.1 --port 8000 --reload

build: build-frontends
build-frontends:
	npm run build
	node scripts/write-release-manifest.mjs

test-fast:
	./scripts/check-doc-paths.sh
	./scripts/check-blame-ignore-revs.sh
	python3 scripts/check-shared-boundaries.py
	python3 scripts/check-finance-ux-f1.py
	python3 -m unittest scripts/test_quality_ratchet.py scripts/test_check_shared_boundaries.py scripts/test_migration_preservation.py scripts/test_deploy_site.py scripts/test_backup_retention.py scripts/test_backup_offhost.py scripts/test_restore_drill.py ops/actions-runner/test_routing.py apps/server/tests/test_monitor_alerts.py
	node scripts/check-e2e-discovery.mjs
	node --test scripts/serve-spa.test.mjs scripts/composition-path.test.mjs scripts/check-e2e-discovery.test.mjs scripts/test-release-manifest.mjs scripts/verification-ownership.test.mjs

test-backend:
	./scripts/coverage-gate.sh finance
	./scripts/coverage-gate.sh travel
	./scripts/coverage-gate.sh media
	./scripts/coverage-gate.sh server

test-frontend:
	npm run test:finance -- --watch=false --browsers=ChromeHeadlessCI
	npm run test:site -- --watch=false --browsers=ChromeHeadlessCI
	npm run test:web -- --watch=false --browsers=ChromeHeadlessCI

# Fast local iteration only — NOT a gate. Same suites and specs as
# test-frontend, but Karma coverage instrumentation and the coverage gate
# are off (SUITE_KARMA_COVERAGE=0 + --code-coverage=false). Use
# test-frontend / verify-fast for any result you rely on.
test-frontend-quick:
	SUITE_KARMA_COVERAGE=0 npm run test:finance -- --watch=false --browsers=ChromeHeadlessCI --code-coverage=false
	SUITE_KARMA_COVERAGE=0 npm run test:site -- --watch=false --browsers=ChromeHeadlessCI --code-coverage=false
	SUITE_KARMA_COVERAGE=0 npm run test:web -- --watch=false --browsers=ChromeHeadlessCI --code-coverage=false

# One canonical local verification: every gate exactly once (fast checks,
# including the release-manifest fixtures, lint, typecheck, backend
# coverage gates, frontend Karma gates, node suites). `make test` remains
# the test-only subset. `test-frontend-quick` is not a gate.
verify-fast:
	$(MAKE) test-fast
	$(MAKE) lint
	$(MAKE) typecheck
	$(MAKE) test-backend
	$(MAKE) test-frontend
	node --test apps/travel/backend/static/tests/*.test.mjs apps/media/backend/static/tests/*.test.mjs packages/browser/runtime/*.test.mjs packages/ui/*.test.mjs apps/finance/frontend/src/auth-ux.test.mjs

lint: lint-python lint-web

lint-python:
	@py='$(PY)'; [ -x "$$py" ] || py='$(PYTHON)'; \
	 "$$py" -m ruff format --check apps scripts && \
	 "$$py" scripts/quality_ratchet.py check ruff && \
	 "$$py" scripts/quality_ratchet.py check suppressions

lint-web:
	$(PYTHON) scripts/quality_ratchet.py check eslint-finance
	$(PYTHON) scripts/quality_ratchet.py check eslint-site
	$(PYTHON) scripts/quality_ratchet.py check eslint-packages
	$(PYTHON) scripts/quality_ratchet.py check eslint-world-engine
	node --test scripts/engine-purity.test.mjs

typecheck: typecheck-python typecheck-web

typecheck-python:
	@py='$(PY)'; [ -x "$$py" ] || py='$(PYTHON)'; \
	 "$$py" scripts/quality_ratchet.py check mypy

typecheck-web:
	npx tsc -p apps/web/tsconfig.app.json --noEmit --pretty false
	npx tsc -p apps/web/tsconfig.spec.json --noEmit --pretty false
	npx tsc -p apps/finance/frontend/tsconfig.app.json --noEmit --pretty false
	npx tsc -p apps/finance/frontend/tsconfig.spec.json --noEmit --pretty false
	npx tsc -p packages/tsconfig.json --noEmit --pretty false
	npx tsc -p apps/site/tsconfig.app.json --noEmit --pretty false
	npx tsc -p apps/site/tsconfig.spec.json --noEmit --pretty false
	npx tsc -p apps/gallery/tsconfig.app.json --noEmit --pretty false

e2e: build-frontends
	npx playwright test --config apps/finance/frontend/playwright.config.ts

lint-baseline:
	@py='$(PY)'; [ -x "$$py" ] || py='$(PYTHON)'; \
	 "$$py" scripts/quality_ratchet.py update ruff && \
	 "$$py" scripts/quality_ratchet.py update mypy && \
	 $(PYTHON) scripts/quality_ratchet.py update eslint-finance && \
	 $(PYTHON) scripts/quality_ratchet.py update eslint-site && \
	 $(PYTHON) scripts/quality_ratchet.py update eslint-packages && \
	 $(PYTHON) scripts/quality_ratchet.py update eslint-world-engine && \
	 $(PYTHON) scripts/quality_ratchet.py update suppressions

coverage-pin:
	./scripts/coverage-pin.sh

test: test-fast test-backend test-frontend
	node --test apps/travel/backend/static/tests/*.test.mjs apps/media/backend/static/tests/*.test.mjs packages/browser/runtime/*.test.mjs packages/ui/*.test.mjs apps/finance/frontend/src/auth-ux.test.mjs

test-suite-routes:
	docker run --rm --network none --read-only --tmpfs /tmp:rw,size=128m,mode=1777 $(SITE_IMAGE) python -m apps.server.checks

docker-build:
	docker build --build-arg SITE_RELEASE=$(SITE_RELEASE) -t $(SITE_IMAGE) .

docker-up: init-db
	docker network inspect monitoring >/dev/null 2>&1 || docker network create monitoring
	SITE_PORT=8086 SITE_SUBNET=10.86.0.0/28 SESSION_COOKIE_SECURE=0 docker compose -p personal-site-dev build site
	docker compose -p personal-site-dev --profile ops run --rm backup python -m apps.server.migrate --output /data/site.db --if-missing
	SITE_PORT=8086 SITE_SUBNET=10.86.0.0/28 SESSION_COOKIE_SECURE=0 docker compose -p personal-site-dev up -d site

docker-down:
	docker compose -p personal-site-dev down
