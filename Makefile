.DEFAULT_GOAL := help

ENV_FILE ?= .env.local
COMPOSE = docker compose $(if $(wildcard $(ENV_FILE)),--env-file "$(ENV_FILE)") -f compose.yaml

.PHONY: help build up down

help:
	@echo "make build  Build the Docker image"
	@echo "make up     Start the service in the background"
	@echo "make down   Stop and remove the service container"
	@echo "Configuration: exported variables or $(ENV_FILE) (override with ENV_FILE=path)"

build:
	$(COMPOSE) build

up:
	$(COMPOSE) up -d --no-build

down:
	$(COMPOSE) down
