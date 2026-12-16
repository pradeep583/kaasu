# Ledgerly: technical guide and interview prep

Ledgerly is an import-first personal finance web app for India. You upload a bank statement CSV (no bank passwords, no bank sync), and it categorizes spending, finds subscriptions, suggests budgets, tracks investments and shows net worth. This guide explains how it was built, why each choice was made, what it costs, and how to talk about it in an interview.

Read order if you are short on time: section 1, section 3, section 5, then the Q&A in section 10.

---

## 1. The 60-second pitch

> People quit budgeting apps for four reasons: bank sync breaks, categorizing is endless work, the price is high, and they don't trust an app with their bank login. Ledgerly is import-first. You upload a statement CSV, so there are no credentials to leak and no sync to break. It remembers how you categorize each merchant so the work shrinks over time, it detects subscriptions from repeating charges, it suggests budgets from your own history, and it puts budget, subscriptions, investments and net worth in one place. It is built as a TypeScript monorepo: React and Vite on the front, Express and Prisma on Postgres behind it, and a shared package of zod schemas so both sides agree on every shape.

Where the idea came from: research of Hacker News threads, review roundups, and discussions around Firefly III and Actual Budget (both are open-source budgeting tools). The recurring complaints became the product requirements.

---

## 2. How it was built, in order

| Step | What was built | Why in this order |
|---|---|---|
| 1. Research and scope | Problem research, then a decision to build the finance tracker web-first | Pick the problem before the stack |
| 2. Plan | Monorepo layout, data model, milestones, written and approved before coding | Cheap to change a plan, expensive to change a schema |
| 3. Foundation | npm workspaces, Postgres, Prisma schema and migration, auth, app shell | Everything else depends on identity and a database |
| 4. Core money | Accounts, transactions, categories, CSV import wizard with dedupe | The product is useless without data in it |
| 5. Automation | Rules and merchant memory, review inbox, budgets with auto-suggest | This is the differentiator: less manual work |
| 6. Subscriptions | Cadence detection, price-change flags, renewal dates | Needs real transaction history to detect from |
| 7. UI redesign | "Bank passbook" theme, dark mode, motion, command palette | Done after behavior worked so design could be judged on real data |
| 8. Import testing | Tested a messy synthetic statement, fixed the gaps it exposed | Found real bugs (section 8) |
| 9. Design audit loop | Replaced emojis with an icon system, custom category picker, phone layout | Audit, fix, re-audit, twice |
| 10. Investments | Holdings model, summary, allocation, page | Manual entry first; no live prices |
| 11. Net worth | Balances from accounts and holdings, 12-month chart, dashboard strip | Needs both accounts and holdings to exist |

The pattern worth naming in an interview: **plan, build a vertical slice, test it against realistic messy data, fix what breaks, repeat.**

---

## 3. Architecture

```
┌──────────────────────────── browser ────────────────────────────┐
│  React 18 + Vite 5 + react-router 6 + motion + lucide-react     │
│  pages/ (Dashboard, Transactions, Budgets, Import, ...)         │
│  lib/api.ts: fetch wrapper + useApi hook (cookies included)     │
└───────────────┬─────────────────────────────────────────────────┘
                │  /api/*  (Vite dev proxy → :4000, same origin)
┌───────────────▼─────────────────────────────────────────────────┐
│  Express 4 API (apps/api)                                       │
│  middleware: cors → json(6mb) → cookie-parser → requireAuth     │
│  routes/    auth.ts, money.ts  (thin: validate, call, respond)  │
│  services/  pure functions: importer, merchant, categorizer,    │
│             recurring, budgets, investments, networth           │
│  db/        Prisma client                                       │
└───────────────┬─────────────────────────────────────────────────┘
                │  Prisma 6
┌───────────────▼──────────────┐      ┌──────────────────────────┐
│  PostgreSQL                  │      │ packages/shared          │
│  money as integer paise      │      │ zod schemas, TS types,   │
└──────────────────────────────┘      │ formatINR, default cats  │
                                      └──────────────────────────┘
                                      (imported by api AND web)
```

### Monorepo layout

```
finance-app/
  apps/api        Express + Prisma + vitest
  apps/web        React + Vite
  packages/shared zod schemas and types used by both
```

### Request lifecycle (example: change a transaction's category)

1. The browser calls `PATCH /api/transactions/:id` with the cookie attached.
2. `requireAuth` verifies the JWT from the `fin_session` cookie and sets `req.userId`.
3. `parseBody` validates the body against a zod schema from `@fin/shared`. A bad body becomes a 400 with the field path.
4. The handler checks the transaction belongs to that user (every query filters by `userId`), updates it, upserts the merchant memory, and sets the category on other uncategorized rows for the same merchant.
5. Errors thrown anywhere reach one `errorHandler`, which maps `HttpError` to its status and everything else to a generic 500 (details are logged, not leaked).

### Why services are pure functions

`recurring.ts`, `budgets.ts`, `categorizer.ts`, `investments.ts` and `networth.ts` take plain data in and return plain data out. They never touch the database or the request. That is why they are easy to unit test, and why the logic can move into a mobile app or a background job unchanged. Routes load data, call a service, and return the result.

---

## 4. Data model (Prisma, Postgres)

| Model | Purpose | Notable detail |
|---|---|---|
| User | Identity | `passwordHash` only; email unique and lowercased |
| Account | A bank, card, cash or wallet | `openingBalancePaise` so balances are opening + transactions |
| Category | Per-user categories | Seeded from defaults at registration; `@@unique(userId, name)` |
| Transaction | The core row | `amountPaise` integer, negative = money out; `dedupeHash`; `@@unique(accountId, dedupeHash)`; `needsReview` |
| Rule | "if text contains X → category" | `priority` decides ties |
| MerchantMemory | merchant → category | Learned from your corrections |
| Import | One upload event | Groups the transactions it created |
| MappingTemplate | Saved CSV column mapping per bank | `@@unique(userId, bankName)` |
| Budget | Limit per category per month | `@@unique(userId, categoryId, month)`; month is `YYYY-MM` |
| Holding | One investment | Stores `investedPaise` and `currentValuePaise` totals, optional `quantity` |
| Subscription | Declared in the schema | **Not used yet.** Detection is computed on demand (see section 9) |

Everything cascades from User, so deleting an account removes all of a person's data in one statement. That makes the "delete my account" feature simple and complete.

---

## 5. Key decisions and tradeoffs

Each row: what we chose, what else was possible, why, and what it costs. Be ready to defend the "cost" column, because that is where interviewers probe.

### 5.1 Import-first instead of bank sync

- **Alternatives:** Account Aggregator (India's consented data-sharing framework), screen scraping, SMS parsing.
- **Why:** The research said broken sync and bank-login distrust are top reasons people quit. Import means no credentials stored, no third-party approval needed, and nothing to break overnight.
- **Cost:** The user must download and upload statements; data goes stale between uploads. We mitigate with a "data may be out of date" banner when an account has no entries for 35+ days.

### 5.2 Money as integer paise, never floats

- **Why:** `0.1 + 0.2 !== 0.3` in floating point. Summing thousands of transactions in floats drifts. Integer paise are exact.
- **Cost:** Convert at the edges: rupees to paise on input, `formatINR` (using `Intl` with the `en-IN` locale for lakh/crore grouping) on output.
- **Limit worth knowing:** Postgres `Int` caps at about 2.1 billion paise, which is about ₹2.1 crore per single value. Fine for one transaction, but a large *total* (a big investment value) could overflow. Switching those columns to `BigInt` is the known fix.

### 5.3 Postgres from day one (not SQLite)

- **Why:** Same engine in development and production, real constraints, real migrations, and `@@unique` constraints that the dedupe design depends on.
- **Cost:** Needs a running server. We use a local Postgres service (Docker was not available on the development machine, though a `docker-compose.yml` is provided).

### 5.4 Monorepo with a shared package

- **Why:** The zod schemas are the contract between client and server. One definition means the two cannot drift, and the same types will serve the future mobile app.
- **Cost:** More setup (workspaces, build order). Prisma's install scripts were skipped by npm in this environment, so `prisma generate` has to be run by hand.

### 5.5 Auth: JWT in an httpOnly cookie

- **Choices made:** bcrypt with cost 12; a 7-day JWT stored in an `httpOnly`, `sameSite=lax` cookie, `secure` in production; one generic error for "unknown email" and "wrong password"; a rate limit of 50 requests per 15 minutes on register and login.
- **Why a cookie and not localStorage:** JavaScript cannot read an httpOnly cookie, so an XSS bug cannot steal the token.
- **Cost, stated honestly:**
  - It is stateless, so "logout" only clears the cookie. A stolen token stays valid until it expires. Fix: a session table or a token version for revocation.
  - Cookies invite CSRF. `sameSite=lax` blocks the common cases; a CSRF token would be the stronger answer.
  - The rate limit applies only to auth routes.

### 5.6 Dedupe with a content hash plus an occurrence counter

- **Problem:** Re-importing the same statement must not double your spending, but two genuine identical purchases on one day (two ₹486.50 Zomato orders) must both survive.
- **Design:** `hash = sha256(accountId | date | amountPaise | normalized description | N)` where `N` counts how many times that exact tuple has appeared *within the file*. Duplicate-looking rows get different hashes by position; a re-import regenerates the same hashes and the database `@@unique(accountId, dedupeHash)` plus `createMany({ skipDuplicates: true })` makes it a no-op.
- **Cost / limit:** If a bank changes how it words a description between exports, the hash changes and a duplicate slips in. If you import overlapping files where the order of identical rows differs, counts can misalign. Acceptable for the scope; the review inbox and preview (which flags duplicates before commit) are the safety net.

### 5.7 Categorization: rules, then memory, then ask

- **Order:** user rules (by priority) → merchant memory → mark `needsReview`.
- **Why not an LLM?** Deterministic, free, private, explainable and instant. An LLM fallback is a reasonable later addition for the uncategorized remainder, with the user's consent about sending data out.
- **Behavior detail:** when you categorize one transaction, other *uncategorized* rows for the same merchant get the same category (`updateMany` where `categoryId` is null), but already-categorized rows are not overwritten. We found this by testing: before the fix, fixing one Zomato row left its siblings in the review queue.
- **Cost:** Merchant names come from normalization (strip `UPI/`, `POS`, `NEFT`, reference numbers). Bad normalization means missed matches.

### 5.8 Subscription detection from cadence, not a merchant list

- **Algorithm (`recurring.ts`):** group outflows by normalized merchant → need at least 2 charges (3 for weekly) → median gap between charges must fall in a weekly (6–8 days), monthly (26–35) or yearly (350–380) window → amounts must be stable: count steps where a charge differs from the previous by more than 2%; more than one step rejects it, and a single step needs at least 3 charges → skip if the next expected charge is more than one period overdue (lapsed) → flag a price change when the last two amounts differ by more than 2%.
- **Why the stability check exists:** the first version flagged rent (fine), but also groceries, food delivery and taxis, because they recur roughly monthly. Variable spend changes almost every time; real subscriptions don't. Tightening the stability rule, with tests, fixed it.
- **Cost:** A genuine subscription with a usage-based amount (an electricity bill) is rejected, and a merchant that happens to charge the same amount monthly (rent) is accepted. That is why the page is titled "Subscriptions & recurring bills" and not just "Subscriptions". Detection is a heuristic, not truth.

### 5.9 Auto-budget = median of the previous 3 months

- **Why median, not mean:** one unusually big month (a trip, an annual fee) shouldn't inflate next month's limit. Months with no spend count as zero. The result is rounded **up** to the next ₹100 so limits feel like human numbers.
- **Cost:** Needs about three months of history; with less, it tells the user so instead of guessing.

### 5.10 Investments: manual totals, no live prices

- **Design:** a holding stores *what you put in* and *what it is worth now*, both as paise totals, plus optional units. Gain and percentage are derived. Allocation uses largest-remainder rounding so the slices always add to exactly 100.
- **Why not fetch prices:** it needs a paid or rate-limited data source, makes the product look authoritative about numbers it cannot guarantee, and pulls toward regulated advice territory. The page says plainly that values are what you enter, and the app never trades or recommends.
- **Cost:** Values go stale until the user updates them. We show an "updated" date per holding.
- **Why totals and not price × units:** mutual fund NAVs have fractional paise, and many holdings (FDs, gold bonds) have no meaningful unit price. Totals keep the model honest and the arithmetic in integers.

### 5.11 Net worth: balances plus holdings, with a deliberately limited chart

- **Formula:** every account's balance (opening + all its transactions) plus holdings. Any negative balance (card dues, overdraft) counts as a liability.
- **The honest limit:** the chart covers *bank and cash only*. Holdings have no price history, so back-filling them as a flat line would invent data. The page says so. A true history needs monthly snapshots stored at write time (a `NetWorthSnapshot` table), which the original plan listed and we have not built.
- **Cost:** The endpoint loads every transaction's account, date and amount to compute balances. Fine for a personal-scale dataset; at scale you would aggregate in SQL (`SUM ... GROUP BY`) or keep running balances.

### 5.12 No bank-statement PDFs, no OCR

- **Why:** Scope. CSV is the format most Indian banks offer for export, and it is parseable deterministically. PDF parsing is a project of its own.

### 5.13 Frontend: local state and a tiny data hook, no state library

- **Choice:** `useApi(path)` returns `{ data, loading, error, reload }`. Pages own their state.
- **Why not Redux/React Query:** the app has few shared client states, and every page refetches after a change. Less code, fewer concepts.
- **Cost:** No caching or request de-duplication. The dashboard issues several requests on every visit. React Query would be the next step if this grew.
- **Known flaw:** a transient API failure while the session check runs can look like being logged out, because the auth provider treats errors as "no session".

### 5.14 Design system decisions

- **Theme:** a "bank passbook" metaphor: ruled debit/credit columns, stamp-style status labels, renewal "stubs". Chosen because it is specific to the subject rather than a generic dashboard.
- **Tokens:** CSS custom properties for color, with a full dark mode; eight category hues (`--c1…--c8`) reused for icons, charts and the allocation strip.
- **Icons:** Lucide icons in tinted tiles, matched **by category name**, not by a stored emoji. That meant existing accounts got the new icons without a data migration. Custom (user-created) categories get a stable hash-based color.
- **Custom category picker:** a native `<select>` cannot render icons, so we built a listbox with arrow-key navigation, Escape, and `position: fixed` so the table's scroll area never clips it. It closes on outside click, scroll or resize.
- **Accessibility floor:** visible focus, `prefers-reduced-motion` respected (count-up and bar-draw animations skip), `aria-label`s on charts and icon-only buttons, status text not conveyed by color alone (labels like "OVER BY ₹1,209.50").
- **Responsive:** the transactions table becomes compact entries under 600px (amount top right, date and category below) and navigation becomes a bottom tab bar.
- **Motion:** used where it explains change: numbers count up once, bars draw in, the nav ribbon slides between items. Not on every hover.

---

## 6. Deep dives you can whiteboard

### 6.1 The import pipeline

```
CSV text ──parseCsvText──▶ rows ──applyMapping──▶ normalized rows
   (handles quotes,         (date format, amount          {date, description,
    BOM, commas in           from signed / debit+credit,   amountPaise,
    narration)               Dr/Cr, (parentheses),         merchant}
                             Indian grouping 1,23,456.78)
        │
        ▼
 withDedupeHashes ──▶ preview: which rows are new / duplicate / unreadable
        │
        ▼ (user confirms)
 categorize (rules → memory → needsReview) ──▶ createMany(skipDuplicates)
```

- **Preview before commit** is a trust feature: the user sees "7 read, 0 duplicates, 1 unreadable" before anything is saved.
- **Unreadable rows are reported with line numbers** instead of silently dropped. A bad row never aborts the import.
- **Column auto-detect:** headers are matched with patterns (`narration|description|particulars`, `withdraw|debit|dr`, `deposit|credit|cr`, a lone `amount`), and the date format is inferred from the first data row (`2026-12-18`, `18-Dec-2026`, `13/05/26`). Ambiguous `03/05/26` defaults to day-first because the app is India-first. Users can override, and can save the mapping as a template per bank.

### 6.2 Merchant normalization

Bank descriptions look like `UPI/ZOMATO ORDER 88123`, `POS 451212 AMAZON PAY, BANGALORE`, `NEFT CR-ACME CORP-REFUND`. Normalization strips payment-rail prefixes and reference numbers so that all Zomato orders collapse to one merchant key. That key drives memory, rules, subscriptions and grouping.

### 6.3 Net worth formula

```
balance(account)  = openingBalance + Σ transactions
assets            = Σ max(balance, 0) over accounts  +  Σ holdings.currentValue
liabilities       = Σ max(-balance, 0) over accounts
netWorth          = assets − liabilities
history[m]        = Σ all accounts' opening + all transactions up to end of month m
```

---

## 7. Testing

- **What exists:** 18 unit tests (vitest) on the pure services: amount and date parsing, merchant normalization, CSV mapping and dedupe, categorizer priority, subscription detection (including variable spend and lapsed cases), budget suggestions, holdings summary (including rounding to 100), net worth (liabilities, history, year boundaries).
- **Manual end-to-end checks in a real browser:** import happy path, bad rows, duplicates, identical same-day purchases, template reuse, re-import idempotency, category picker keyboard use, add/edit/delete holdings, a temporary credit card to prove the liability path, light, dark and phone widths.
- **What is missing, honestly:** no API integration tests (supertest was planned), no React component tests, no automated end-to-end suite (Playwright was planned). The services are well covered; the routes and UI rely on manual checks and TypeScript. If asked, say that, and say what you would add first: integration tests on the import commit and the auth routes.

---

## 8. Bugs found and fixed (great "tell me about a bug" stories)

1. **Subscriptions over-detected.** Rent, groceries, food delivery and taxis showed up as subscriptions with fake price changes. *Cause:* cadence alone is not enough, since variable spending also repeats monthly. *Fix:* an amount-stability rule (at most one price step, with enough evidence), tests for each failure, and a more honest page title.
2. **Budget said "Over budget" at exactly 100%.** Spending equal to the limit is not over. *Fix:* "Limit reached" at 100%, "Over by ₹X" only when exceeded.
3. **Fixing one transaction didn't fix its siblings.** Found while testing import. *Fix:* apply the category to the merchant's other uncategorized rows.
4. **Import required hand-mapping every column.** *Fix:* header and date-format auto-detection.
5. **Layout bugs.** A CSS selector (`.nav-item > *`) overrode the active ribbon's absolute positioning; the transactions table clipped at narrow widths; a CSS grid column with `1fr` let content force horizontal overflow on phones (fix: `minmax(0, 1fr)`).
6. **Environment problems.** The database password didn't match the role (fixed by the user creating the role); Prisma's engine DLL was locked by the running dev server on Windows, so generating the client after a schema change required stopping the server first.

---

## 9. Known limitations and what I'd do next

Be upfront about these; interviewers respect it.

- **`Subscription` table is unused.** Detection runs every time from transactions. That is correct and simple but means we cannot store "I cancelled this" or "ignore this". Fix: persist user decisions and merge them with detection.
- **No net worth snapshots**, so no real history that includes investments.
- **Logout is client-side only** (stateless JWT). Add server-side revocation.
- **CSV travels as JSON text** (capped at 5,000,000 characters by the schema, inside a 6 MB body limit) and is processed fully in memory. Large files would need streaming and a multipart upload.
- **Dedupe is content-based** and can mismatch if a bank rewords a line.
- **No transfer matching.** Moving ₹10,000 from savings to a card shows as an expense and an income. Matching opposite-signed rows across accounts would fix double counting.
- **Single currency (INR).**
- **Tests:** add integration tests for routes and one end-to-end flow.
- **Performance:** the net worth and dashboard calls read all rows; add SQL aggregation or cached balances.
- **Mobile:** an Expo app reusing `packages/shared` and the same API.

---

## 10. Interview Q&A

### Product and scope

**Q: Why this project? What problem does it solve?**
A: People abandon budgeting apps because sync breaks, categorizing is endless, prices are high, and they don't trust an app with bank logins. I built an import-first alternative that removes the credential risk and learns from corrections so the manual work shrinks.

**Q: Who is it for and how did you decide what to build first?**
A: Indian users who bank with UPI and CSV exports. I researched complaints on Hacker News and review roundups, turned each complaint into a requirement, and built in the order where each piece depends on the last: auth, data, import, automation, then the extras.

**Q: Why not just integrate bank APIs?**
A: In India that means the Account Aggregator framework, which needs registration and approvals, and it reintroduces the "sync broke silently" problem. Import is slower for the user but trustworthy and shippable alone.

### Architecture

**Q: Walk me through the architecture.**
A: A TypeScript monorepo with three packages. `web` is React and Vite. `api` is Express with Prisma on Postgres. `shared` holds zod schemas and types that both import, so the request and response contracts can't drift. Routes are thin; the logic lives in pure service functions that I unit test.

**Q: Why a shared package?**
A: One source of truth for validation and types. The server validates with the same schema the client's types come from. It also means a future mobile app gets them for free.

**Q: Why Express and not something like NestJS or Next.js API routes?**
A: The API is small and I wanted to see every layer: middleware order, error handling, validation. Express with zod gives that with little code. The cost is that I wrote conventions (wrapper for async errors, a single error handler) that a framework would provide.

**Q: Why Prisma?**
A: Typed queries from one schema file, migrations, and good fit with TypeScript. The cost is a generated client (a build step) and that complex aggregation sometimes needs raw SQL. For this app, plain Prisma queries were enough.

**Q: How does the frontend talk to the API?**
A: A small `api()` function using `fetch` with cookies, and a `useApi` hook returning data, loading, error and reload. In development, Vite proxies `/api` to the server so the browser sees one origin and cookies just work.

**Q: Why no Redux or React Query?**
A: Few shared client states and every page reloads after a change. I chose less machinery. If pages needed shared caches or request de-duplication, I would adopt React Query.

### Data and correctness

**Q: How do you store money?**
A: Integer paise. Floats can't represent 0.1 exactly, and totals drift. Formatting happens only at display using `Intl` with `en-IN`. One caveat: a Postgres `Int` tops out near ₹2.1 crore, so very large totals would need `BigInt`.

**Q: How do you stop duplicate imports?**
A: A SHA-256 hash of account, date, amount, normalized description, and an occurrence counter within the file. A unique index on `(accountId, dedupeHash)` plus `skipDuplicates` makes re-imports no-ops, while two real identical purchases on the same day get different counters and both survive. The weakness is a bank rewording a line between exports.

**Q: How do you handle messy bank CSVs?**
A: Tolerant parsing (quoted fields, commas inside narration, byte-order marks), amounts with Dr/Cr suffixes, parentheses negatives and Indian digit grouping, several date formats, and a preview that reports unreadable rows with line numbers rather than failing the whole file.

**Q: How does categorization work?**
A: Rules by priority, then a per-merchant memory learned from the user's corrections, otherwise the row goes to a review queue. It's deterministic and private. When a user fixes one row, other uncategorized rows from that merchant are updated too, but categorized ones are never overwritten.

**Q: How do you detect subscriptions?**
A: Group outflows by merchant, require a steady weekly, monthly or yearly median gap, require stable amounts (at most one price step), and drop ones that are overdue by more than a period. Price changes are flagged when the last two charges differ by more than 2%. I found false positives (groceries, taxis) in testing and added the stability rule.

**Q: How are budget suggestions computed?**
A: The median of each category's spend over the previous three full months, counting empty months as zero, rounded up to the next ₹100. Median because one outlier month shouldn't inflate the limit.

**Q: What does net worth include, and what is its limitation?**
A: Account balances plus holdings, with negative balances counted as owed. The chart only covers bank and cash because holdings have no price history; faking it would invent data. A correct history needs stored monthly snapshots.

**Q: Why store investments as totals instead of price times quantity?**
A: Mutual fund NAVs have fractional paise, and FDs or gold bonds have no unit price. Totals keep arithmetic exact and the model honest. Units are optional for display.

### Security

**Q: How is auth implemented and what are its weaknesses?**
A: bcrypt (cost 12), a 7-day JWT in an httpOnly, sameSite=lax cookie (secure in production), one generic message for bad email or password, and a rate limit on auth routes. Weaknesses: stateless tokens can't be revoked on logout, CSRF relies on sameSite rather than a token, and only auth routes are rate-limited.

**Q: How do you prevent users seeing each other's data?**
A: Every query filters by the authenticated `userId`, and lookups by id use `findFirst({ id, userId })` so a guessed id returns 404, not someone else's row. Deleting a user cascades to all their data.

**Q: What about validating input?**
A: Every body goes through a zod schema and failures return a 400 listing the field path. Amounts are validated as integers, dates by pattern, and enums for asset classes and account types.

**Q: Why no bank credentials at all?**
A: It removes the highest-risk data from the product. There's nothing to leak, and no regulatory burden of storing credentials.

### Frontend and design

**Q: How did you approach the UI?**
A: I picked a metaphor tied to the subject, a bank passbook with ruled columns and stamp-style labels, then built it with CSS variables, a full dark mode, and a small set of motion moments. I ran audit loops: screenshot every page, list defects, fix, re-check.

**Q: Why build a custom category dropdown?**
A: A native select can't show icons. The custom listbox supports arrow keys, Enter and Escape, closes on outside click or scroll, and is positioned with `fixed` so scrolling tables don't clip it.

**Q: How did you handle accessibility?**
A: Visible focus, reduced-motion support, aria labels on charts and icon-only buttons, and status shown with words as well as color.

**Q: How did you make it work on phones?**
A: Under 600px the table becomes stacked entries and navigation turns into a bottom bar. I tested at 375px and found an overflow caused by a `1fr` grid column; `minmax(0, 1fr)` fixed it.

### Testing and process

**Q: How did you test it?**
A: Unit tests on the pure logic (18), plus manual end-to-end runs in a browser with deliberately messy synthetic data. I'd be upfront that routes and UI have no automated tests yet; integration tests on import and auth are the next thing I'd add.

**Q: Tell me about a hard bug.**
A: Subscription detection flagged groceries and taxis. The cause was assuming recurring dates implied a subscription. I added an amount-stability check, wrote tests for the false positives, and relabeled the page, since the detector finds recurring bills too.

**Q: What would you change if this had 100,000 users?**
A: Move aggregation into SQL, stream CSV uploads, add server-side session revocation and a CSRF token, store net worth snapshots, add integration tests and monitoring, and cache dashboard data.

**Q: What did you deliberately leave out?**
A: Live bank sync, live prices, advice or trading, multi-currency, shared household views, PDF parsing, and an LLM categorizer. Each has a reason: trust, cost, regulation or scope.

**Q: Did you use AI to build this?**
A: Be honest. A good answer: "Yes, I used an AI coding assistant for much of the implementation and I directed the product decisions, tested the behavior, and reviewed the tradeoffs. I can walk through any file." Make sure that last sentence is true: run the app and read the services, routes and schema before an interview.

---

## 11. Quick-reference numbers and facts

- Stack: React 18, Vite 5, react-router 6, motion, lucide-react; Express 4, Prisma 6, PostgreSQL; zod; bcryptjs; jsonwebtoken; csv-parse; express-rate-limit; vitest; TypeScript throughout.
- Auth: bcrypt cost 12, JWT 7 days, cookie `fin_session`, rate limit 50 per 15 minutes on register and login.
- JSON body limit: 6 MB; CSV text capped at 5,000,000 characters.
- Subscription windows: weekly 6–8 days, monthly 26–35, yearly 350–380; amount tolerance 2%.
- Budget suggestion: median of 3 previous months, rounded up to ₹100.
- Stale-data banner: no entries for 35+ days.
- Net worth chart: last 12 month-ends, bank and cash only.
- Tests: 18 unit tests, all on pure services.

## 12. How to run it (so you can demo it)

```powershell
npm install
npm run db:generate -w @fin/api        # npm skips install scripts here
# set DATABASE_URL and JWT_SECRET in apps/api/.env
npm run db:migrate -w @fin/api
npm run db:seed -w @fin/api            # demo@example.com / demo-password-1, synthetic data
npm run dev                            # API on :4000, web on the next free port from 5173
```

Demo script (3 minutes): sign in with the demo user → Dashboard (spending strip, net worth) → Import a CSV and show the preview with a duplicate and a bad row → categorize one Zomato row and watch its siblings clear → Subscriptions (price-change badge) → Budgets "suggest" → Investments and Net worth.
