.PHONY: setup dev lint typecheck test eval smoke build audit

setup:
	corepack enable
	pnpm install --frozen-lockfile

dev:
	pnpm dev

lint:
	pnpm lint

typecheck:
	pnpm typecheck

test:
	pnpm test

eval:
	node scripts/bundle-budget.mjs

smoke:
	pnpm test:e2e

build:
	pnpm build

audit:
	pnpm audit --prod --audit-level=high
