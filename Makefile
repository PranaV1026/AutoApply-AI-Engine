SHELL := /bin/bash
COMPOSE ?= docker compose
POSTGRES_SERVICE ?= postgres
.PHONY: help up down restart logs ps n8n-open migrate db-shell install-all lint-all

help:
	@echo "make up           Build and start the local Compose stack"
	@echo "make down         Stop the stack, keeping data volumes"
	@echo "make restart      Restart services"
	@echo "make logs         Follow Compose logs"
	@echo "make ps           List services"
	@echo "make n8n-open     Show the n8n URL"
	@echo "make migrate      Run all pending migrations"
	@echo "make db-shell     Open psql inside the postgres container"
	@echo "make install-all  Install workspace dependencies"
	@echo "make lint-all     Run the root lint script"

up:
	npm run setup
	$(COMPOSE) up -d --build

down:
	$(COMPOSE) down

restart:
	$(COMPOSE) restart

logs:
	$(COMPOSE) logs -f

ps:
	$(COMPOSE) ps

n8n-open:
	@echo "Open http://localhost:$${N8N_PORT:-5678}"

migrate:
	npm run setup
	$(COMPOSE) run --rm --build migrate

db-shell:
	$(COMPOSE) exec $(POSTGRES_SERVICE) sh -c 'exec psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

install-all:
	npm ci

lint-all:
	npm run lint
