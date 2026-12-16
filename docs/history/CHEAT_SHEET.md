# Ledgerly cheat sheet (one page)

Full detail: [TECHNICAL_GUIDE.md](TECHNICAL_GUIDE.md)

## Pitch (say this first)
Import-first personal finance app for India. Upload a bank CSV (no bank login, no sync) → it categorizes, finds subscriptions, suggests budgets, tracks investments, shows net worth. It learns your corrections, so manual work shrinks over time.

## Stack
React 18 + Vite · Express 4 + Prisma 6 · PostgreSQL · zod · TypeScript monorepo (`web`, `api`, `shared`). `shared` holds zod schemas and types used by both sides.

## 7 decisions, each with its cost
| Decision | Why | Cost |
|---|---|---|
| Import, not bank sync | No credentials to leak; nothing breaks overnight | Data goes stale; user must upload |
| Money as integer paise | Floats drift (0.1 + 0.2) | Convert at edges; Postgres `Int` caps near ₹2.1 cr per value |
| Postgres from day one | Real constraints; dedupe relies on a unique index | Needs a running server |
| JWT in httpOnly cookie | JS can't read it, so XSS can't steal it | Can't revoke on logout; CSRF rests on sameSite=lax |
| Rules → merchant memory → ask | Deterministic, private, free | Depends on merchant-name cleanup |
| Median of 3 months for budgets | One odd month doesn't skew it | Needs ~3 months of history |
| Investments entered by hand | No price feed, no advice territory | Values go stale; shows "updated" date |

## Algorithms in one line each
- **Dedupe:** `sha256(account | date | amount | description | Nth occurrence in file)` + unique index + `skipDuplicates`. Re-import = no-op; two real identical purchases both survive.
- **Subscriptions:** median gap in weekly 6–8d / monthly 26–35d / yearly 350–380d; amounts stable (≤1 step >2%); drop if overdue by more than one period; flag price change >2%.
- **Budget suggest:** median of previous 3 full months (empty = 0), rounded up to ₹100.
- **Net worth:** Σ account balances (opening + transactions) + holdings; negative balances count as owed. Chart = bank and cash only (holdings have no price history).
- **Allocation %:** largest-remainder rounding so slices sum to exactly 100.

## Security facts
bcrypt cost 12 · JWT 7 days · cookie `fin_session` (httpOnly, sameSite=lax, secure in prod) · generic login error · auth rate limit 50 / 15 min · every query filters by `userId` (guessed id → 404) · zod on every body.

## Bugs to tell as stories
1. Subscriptions flagged groceries/taxis → added amount-stability rule + tests.
2. "Over budget" at exactly 100% → "Limit reached".
3. Categorizing one Zomato row left its siblings in review → apply to same-merchant uncategorized rows.
4. Phone overflow from `1fr` grid → `minmax(0, 1fr)`.

## Be upfront about
Only the pure logic has automated tests (18); no API/UI tests yet. `Subscription` table unused (detection runs on demand). No net worth snapshots. Logout only clears the cookie. CSV is capped at 5,000,000 chars and processed in memory. No transfer matching between accounts. Single currency.

## If asked "what next / at scale?"
SQL aggregation instead of loading all rows · server-side session revocation + CSRF token · stream CSV uploads · monthly net worth snapshots · integration tests for import and auth · transfer matching · Expo mobile app reusing `shared`.

## "Did you use AI?"
"Yes, an AI coding assistant did much of the implementation. I set the product direction, tested behavior, and reviewed the tradeoffs, and I can walk through any file." (Only say it if true: read the schema, import code, subscription detector and auth routes first.)

## Demo (3 min)
Sign in `demo@example.com` → Dashboard → Import CSV (preview shows a duplicate + bad row) → categorize one Zomato row, siblings clear → Subscriptions (price-change badge) → Budgets "Suggest" → Investments → Net worth.
Run: `npm run db:generate -w @fin/api`, `npm run db:migrate -w @fin/api`, `npm run db:seed -w @fin/api`, `npm run dev`.
