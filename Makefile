SHELL := /bin/bash

UNIT_TIMEOUT ?= 30
COVERAGE_TIMEOUT ?= 120
E2E_TIMEOUT ?= 350
E2E_ARGS ?=
FULL_TIMEOUT ?= 350
LINT_TIMEOUT ?= 30
FORMAT_TIMEOUT ?= 30
MPR_UI_DEMO_BASE_URL ?= http://localhost:4443

.PHONY: test test-unit test-coverage test-e2e lint format ci
.PHONY: up down
.PHONY: test-delivery
.PHONY: test-demo
.PHONY: test-pages
.PHONY: test-tauth-platform
.PHONY: release publish deploy

test:
	timeout -k $(FULL_TIMEOUT)s -s SIGKILL $(FULL_TIMEOUT)s npm test

test-unit:
	timeout -k $(UNIT_TIMEOUT)s -s SIGKILL $(UNIT_TIMEOUT)s npm run test:unit

test-coverage:
	timeout -k $(COVERAGE_TIMEOUT)s -s SIGKILL $(COVERAGE_TIMEOUT)s npm run test:coverage

test-e2e:
	timeout -k $(E2E_TIMEOUT)s -s SIGKILL $(E2E_TIMEOUT)s npm run test:e2e -- $(E2E_ARGS)

test-delivery:
	PYTHONDONTWRITEBYTECODE=1 uv run --with pytest python -m pytest -q tests/integration/test_demo_delivery.py

test-demo:
	MPR_UI_DEMO_BASE_URL="$(MPR_UI_DEMO_BASE_URL)" timeout -k $(E2E_TIMEOUT)s -s SIGKILL $(E2E_TIMEOUT)s npx playwright test tests/e2e/demo-stack.spec.js

test-pages:
	timeout -k $(E2E_TIMEOUT)s -s SIGKILL $(E2E_TIMEOUT)s node --test tests/integration/pages-artifact.test.js

test-tauth-platform:
	timeout -k $(FULL_TIMEOUT)s -s SIGKILL $(FULL_TIMEOUT)s node --test tests/integration/tauth-platform.test.js

.PHONY: test-consumer-themes
test-consumer-themes:
	@test -n "$${MPR_UI_CONSUMER_ROOT}" || { echo 'MPR_UI_CONSUMER_ROOT must select the consumer checkout directory'; exit 2; }
	node scripts/verify-consumer-themes.mjs

lint:
	timeout -k $(LINT_TIMEOUT)s -s SIGKILL $(LINT_TIMEOUT)s npm run lint --if-present

format:
	timeout -k $(FORMAT_TIMEOUT)s -s SIGKILL $(FORMAT_TIMEOUT)s npm run format --if-present

ci: lint format test-coverage test-e2e test-pages

up:
	@./up.sh

down:
	@./down.sh

FWD_EXECUTABLE ?= fwd

.PHONY: release publish deploy

.PHONY: validate
validate:
	@"$(FWD_EXECUTABLE)" app-validate --app-root "$(CURDIR)" </dev/null

release publish deploy:
	@application_root="$$(git rev-parse --show-toplevel)"; \
	if ! command -v "$(FWD_EXECUTABLE)" >/dev/null 2>&1; then \
		printf 'Gateway runtime is unavailable: %s. Install a released runtime and add its command directory to PATH.\n' \
			"$(FWD_EXECUTABLE)" >&2; \
		exit 2; \
	fi; \
	exec "$(FWD_EXECUTABLE)" "$@" --app-root "$${application_root}"
