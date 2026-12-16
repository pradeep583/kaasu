# Kaasu

Import-first personal finance for India (₹): transactions, budgets, subscriptions, loans, goals, investments and net worth. No bank passwords are ever requested; you import statements (CSV or PDF) or add entries by hand. Not financial advice.

**Apps in this repo**
- `apps/web`: React 18 + Vite + TypeScript. Also installable as a PWA.
- `apps/api`: Express + Prisma + Postgres.
- `apps/phone`: Capacitor Android shell. The whole API runs **on the phone** (PGlite in a Web Worker), so the APK needs no server and data stays on the device.
- `apps/mobile`: Expo (React Native) app. Its own project with its own `package.json` (not an npm workspace); see its README.
- `docs/`, `branding/` (logos), `scripts/` (APK build, device schema, stress test).
- `packages/shared`: zod schemas and types used by all of them.

## Setup (web and API)
1. Postgres 16. With Docker: `docker compose up -d`. Otherwise create a database `fin` with user `fin` / password `fin`, or edit `DATABASE_URL`.
2. `copy apps\api\.env.example apps\api\.env` and set `JWT_SECRET`. Never commit `.env`.
3. `npm install`
4. `npm run db:generate -w @fin/api`, then `npm run db:migrate -w @fin/api`
5. Optional synthetic demo data: `npm run db:seed`, then sign in with `demo@example.com` / `demo-password-1` (local use only).
6. `npm run dev`: web at http://localhost:5173 (or the next free port), API at http://localhost:4000.

## Android APK (runs fully on the phone)
`npm run apk` builds `releases/Kaasu.apk` (the `releases/` folder is git-ignored). Database changes ship as SQL files in `apps/api/prisma/migrations`; the phone applies them on its own at launch, so installing a new APK keeps existing data. See [docs/ANDROID.md](docs/ANDROID.md).

## Scripts
- `npm test -w @fin/web` and `npm test -w @fin/api`: unit tests
- `npm run test:phone`: runs the API against the on-device database
- `npm run typecheck`: shared, api and web
- `npm run build`: production web build

## What it does
- Transactions with search (including notes and tags), filters (category, tag, dates, amount), notes and tags, Undo on delete, PDF statement download.
- Loans, goals and subscriptions record their money as transactions that remember their source, so Home, Budgets, Reports and the PDF all agree. Money moved into a goal is not counted as spending.
- Budgets with category and overall limits, alerts, reminders.
- Password reset by a 6-digit emailed code on the web (see [docs/SECURITY.md](docs/SECURITY.md)); the phone app uses its recovery code.
- App lock with PIN and fingerprint; the eye icon hides amounts and asks for the fingerprint or PIN to show them again.
- Own date pickers, option sheets, calculator and dialogs instead of the browser's; optional glass effects and motion settings.

## Docs
Index: [docs/README.md](docs/README.md)

- [docs/UI_UX.md](docs/UI_UX.md): design rules to follow when changing screens
- [docs/SMOOTHNESS.md](docs/SMOOTHNESS.md): how animations and transitions are kept smooth
- [docs/TECHNICAL_GUIDE.md](docs/TECHNICAL_GUIDE.md): architecture and decisions
- [docs/ANDROID.md](docs/ANDROID.md), [docs/MOBILE.md](docs/MOBILE.md): phone apps
- [docs/TESTING.md](docs/TESTING.md): how to test
- [docs/PLAN.md](docs/PLAN.md): roadmap; past phase notes are in `docs/history/`
