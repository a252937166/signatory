# Signatory. Run `make help` for the list.
SHELL := /bin/bash
.DEFAULT_GOAL := help

AEVUM_RPC  ?= https://rpc-test.qday.info
FORK_PORT  ?= 8555
FORK_CHAIN := 440050
FORGE      := $(shell command -v forge 2>/dev/null || echo $$HOME/.foundry/bin/forge)
ANVIL      := $(shell command -v anvil 2>/dev/null || echo $$HOME/.foundry/bin/anvil)
# Keys come from your environment (.env.example lists them). On macOS, scripts/with-keys.sh
# reads them from the keychain instead: make KEYS=scripts/with-keys.sh evidence
KEYS       ?=

.PHONY: help install signer build test test-fork test-core compat verify check fork deploy-fork deploy-aevum evidence drill-setup drill dev dev-fork

help: ## Show this list
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  \033[36mmake %-13s\033[0m %s\n", $$1, $$2}'

install: ## Fetch Solidity libraries and JavaScript packages
	git submodule update --init --recursive
	pnpm install

signer: ## Build signer/bin/signatory on QDay's Go SDK (builds liboqs 0.16 locally first)
	signer/scripts/build-liboqs.sh
	cd signer && PKG_CONFIG_PATH="$$PWD/.deps/pkgconfig" CGO_ENABLED=1 go build -o bin/signatory .
	signer/bin/signatory version

build: ## Compile contracts and check they only use opcodes Aevum has
	cd contracts && $(FORGE) build
	node tools/check-shanghai.mjs contracts/out

test: ## Contract tests with real ML-DSA-65 signatures (local, no network)
	cd contracts && $(FORGE) test --no-match-path 'test/fork/*' -vv

test-fork: ## The same flows against the real tUSD8 code on a fork of Aevum
	cd contracts && $(FORGE) test --match-path 'test/fork/*' --fork-url $(AEVUM_RPC) -vv

test-core: ## TypeScript core: Merkle tree, references, digests, addresses, invoice IDs, finding a payment
	pnpm --filter @signatory/core test

compat: ## QDay's Go SDK and the browser signer: same key, each verifies the other, both verify on-chain
	pnpm --filter @signatory/scripts compat

verify: build ## Rebuild and show that the contracts on Aevum were created from this source (reads only)
	pnpm --filter @signatory/scripts verify

check: build test test-fork test-core ## Everything CI runs
	pnpm -r typecheck
	pnpm format:check

fork: ## Local copy of Aevum testnet on 127.0.0.1:8555 (chain 440050)
	$(ANVIL) --fork-url $(AEVUM_RPC) --hardfork shanghai --chain-id $(FORK_CHAIN) --port $(FORK_PORT) --gas-price 1000000000

deploy-fork: build ## Deploy to `make fork`
	CHAIN=fork $(KEYS) pnpm --filter @signatory/scripts run deploy

deploy-aevum: build ## Deploy to Aevum testnet (needs DEPLOYER_PRIVATE_KEY and MERCHANT_PRIVATE_KEY)
	$(KEYS) pnpm --filter @signatory/scripts run deploy

evidence: ## Run the recorded payment scenario on Aevum with SDK signatures. RUN=<tag> names its invoices
	$(KEYS) pnpm --filter @signatory/scripts run evidence
	pnpm --filter @signatory/scripts run evidence:md

drill-setup: ## Fund the Q-Day drill's two treasuries and approve its bills
	$(KEYS) pnpm --filter @signatory/scripts run drill:setup

drill: ## Run the Q-Day drill once and record it
	$(KEYS) pnpm --filter @signatory/scripts run drill
	pnpm --filter @signatory/scripts run evidence:md

dev: ## Web app on http://localhost:3000 against Aevum testnet
	$(KEYS) pnpm --filter web dev

dev-fork: ## Web app against `make fork`
	NEXT_PUBLIC_CHAIN=fork $(KEYS) pnpm --filter web dev
