# call-record-ui: local commands. `make help` lists them.
#
# Local run needs a checkout of call-record-api next to this one (API_DIR),
# with its .env filled in (CALL_RECORD_DB_*, CALL_RECORD_ASSERTION_SECRET).

API_DIR ?= ../call-record-api
# callrecord-dev, the API's dev server with the sign-in launcher
DEV_API ?= http://127.0.0.1:8090
UI_PORT ?= 8080

.PHONY: help install run api dev test typecheck build preview docker-up docker-down docker-logs

help:
	@echo "Local development"
	@echo "  make run          API dev server + UI together  → http://127.0.0.1:5173/"
	@echo "  make api          API dev server only (callrecord-dev, $(DEV_API))"
	@echo "  make dev          UI only (Vite), with /api and /dev proxied to $(DEV_API)"
	@echo "Checks"
	@echo "  make test         vitest"
	@echo "  make typecheck    tsc"
	@echo "  make build        static bundle in dist/"
	@echo "  make preview      serve dist/ (after make build)"
	@echo "Docker (UI only; start the API with its own docker compose first)"
	@echo "  make docker-up    build and start  → http://127.0.0.1:$(UI_PORT)/admin.html"
	@echo "  make docker-down  stop and remove"
	@echo "  make docker-logs  follow the UI logs"

# npm install only when package-lock.json changed
node_modules/.package-lock.json: package-lock.json
	npm install
install: node_modules/.package-lock.json

# The API dev server in the background, Vite in front; Ctrl+C stops both.
run: install
	@set -e; \
	( cd $(API_DIR) && exec go run ./frontiir/cmd/callrecord-dev ) & api=$$!; \
	trap 'kill $$api 2>/dev/null; wait $$api 2>/dev/null' EXIT INT TERM; \
	echo "Waiting for the API dev server on $(DEV_API) ..."; \
	for i in $$(seq 1 60); do \
	  curl -s -o /dev/null $(DEV_API)/dev/assertion && break; \
	  kill -0 $$api 2>/dev/null || { echo "API dev server stopped: see the log above"; exit 1; }; \
	  sleep 1; \
	done; \
	CALL_RECORD_DEV_API=$(DEV_API) npx vite --host 127.0.0.1

api:
	$(MAKE) -C $(API_DIR) dev

dev: install
	CALL_RECORD_DEV_API=$(DEV_API) npx vite --host 127.0.0.1

test: install
	npm test

typecheck: install
	npm run typecheck

build: install
	npm run build

preview: build
	npx vite preview --host 127.0.0.1

docker-up:
	UI_PORT=$(UI_PORT) docker compose up -d --build
	docker compose ps

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f ui
