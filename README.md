# Ledgerly (working name)

Import-first personal finance: budgets, subscriptions, investments and net worth. No bank passwords are ever requested; you upload statement CSVs. India-first (INR, DD/MM dates).

Stack: React (Vite) + Express + Postgres (Prisma), TypeScript monorepo (npm workspaces), plus an Expo (React Native) mobile app in `apps/mobile`.

## Setup
1. Postgres 16 running locally. With Docker: `docker compose up -d`. Without Docker, create a database `fin` with user `fin` / password `fin`, or edit `DATABASE_URL`.
2. `copy apps\api\.env.example apps\api\.env` and set `JWT_SECRET`.
3. `npm install`
4. `npm run db:generate -w @fin/api` (npm skips install scripts in some setups) then `npm run db:migrate -w @fin/api`
5. Optional demo data (synthetic): `npm run db:seed` then sign in with `demo@example.com` / `demo-password-1`
6. `npm run dev` — web at http://localhost:5173 (or the next free port), API at http://localhost:4000

## Mobile
`apps/mobile` is a standalone Expo project (not an npm workspace). See [docs/MOBILE.md](docs/MOBILE.md) for running it, building an Android APK, and installing the web app as a PWA.

## Scripts
- `npm test` — unit tests for importer, categorizer, subscription detection, budgets, investments and net worth
- `npm run typecheck` — shared, api and web
- `npm run build` — production build of the web app (includes the PWA files)

## Docs
- [docs/TECHNICAL_GUIDE.md](docs/TECHNICAL_GUIDE.md) — architecture, decisions, tradeoffs, interview Q&A
- [docs/CHEAT_SHEET.md](docs/CHEAT_SHEET.md) — one-page summary
- [docs/MOBILE.md](docs/MOBILE.md) — phone apps

## Status
Implemented: auth, accounts, CSV import with dedupe and mapping templates, categorization with merchant memory and rules, transaction search, budgets with auto-suggest, subscription detection, investments (manual holdings), net worth, glass UI with dark mode, installable web app, and a native mobile app (sign in, home, activity, budgets, wealth). Not financial advice.
