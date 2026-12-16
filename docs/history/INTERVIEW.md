# Kaasu: interview notes

## Say it in 30 seconds

> Kaasu is a personal finance app for India. You import your bank statement as a PDF or CSV, so it never
> asks for your bank password. It tracks spending, budgets, subscriptions, loans and goals. The Android
> app works fully offline: the same backend code runs inside the phone, with a database stored on the device.

## Show it in 2 minutes

1. **Home**: spent this month, and "Safe to spend today" (what's left, minus upcoming bills, per day).
2. **Add** (the + button): type `120+45`, tap a category, save. Then add it again from the recent row.
3. **Import**: pick a PDF statement. Columns are found automatically and duplicates are skipped.
4. **Loans**: add one and show the monthly payment and end date. Net worth updates.
5. **Settings**: change the colour theme, then turn on airplane mode and keep using the app.

## What it's built with

| Part | Technology |
|---|---|
| Web app | React 18, TypeScript, Vite |
| API | Node, Express, Prisma, PostgreSQL |
| Shared rules | One package of Zod schemas used by both sides |
| Android app | Capacitor; PGlite (Postgres compiled to WebAssembly) in a Web Worker |
| Tests | Vitest: API, web, and the on-device database |

## Problems worth talking about

Each is a short story: the problem, what was done, what it cost.

**1. Offline Android without writing the backend twice**
The Express routes run unchanged inside a Web Worker, against PGlite instead of a Postgres server.
Small stand-ins replace the Node-only parts. Cost: the database takes several seconds to start on a
slow device, so saved screens are shown from a cache while it loads.
Code: `apps/web/src/device/server.ts`

**2. Money must never be off by a paisa**
Amounts are whole numbers of paise, so `0.1 + 0.2` problems can't happen. Early on, the column was a
32-bit integer, which couldn't hold more than about ₹2.1 crore. A migration changed it to a double, which
is still exact for whole numbers this size, and input is capped at ₹100 crore.
Code: `packages/shared/src/index.ts`

**3. Reading bank PDFs**
A PDF has no table, only words at x/y positions. The importer groups words into lines, finds the
header, assigns each word to a column and joins descriptions that wrap onto two lines.
Limit: scanned (photo) statements aren't supported.
Code: `apps/web/src/features/import/statementTable.ts`

**4. Importing the same statement twice**
Each row gets a fingerprint from account, date, amount and description, so repeats are skipped.
Code: `apps/api/src/services/importer`

**5. Categories without AI**
Your own rules win, then what it learned from your corrections, then built-in keywords. It's predictable
and works offline.
Code: `apps/api/src/services/categorizer.ts`

**6. Making it feel smooth on Android**
Measured frame timings on the emulator instead of guessing. A frosted-glass blur behind the bottom bar
cost about a quarter of the frames, so it was dropped. Animations use only `transform` and `opacity`.

**7. A bug that only showed in one place**
One tab switcher stopped animating. Cause: when a choice is stored in the page address, the browser never
fires the radio button's `change` event. Listening for `click` fixed it.
Code: `apps/web/src/lib/segSlide.ts`

## Questions you should expect

- **Why import files instead of connecting to banks?** No bank password to protect, and no paid aggregator.
  The trade-off is that you have to import by hand.
- **How are passwords stored?** Hashed with bcrypt. There's a one-time recovery code, stored hashed too.
- **What happens if the phone is lost?** The data lives only on the phone, so you need the backup export.
- **What would you do next?** Faster database start (probably native SQLite), automatic cloud backup,
  reading payment SMS to add transactions, and testing on more real phones.
- **What's weak right now?** Startup speed, PDF import is only tested on a few layouts, and there's no
  published store build.

## Before the interview

- Run the app and the tests yourself, and open each file named above. Interviewers ask follow-ups.
- If you used AI tools to build it, say so, and be ready to explain the decisions in your own words.

```powershell
npm test -w @fin/api
```

```powershell
npm test -w @fin/web
```
