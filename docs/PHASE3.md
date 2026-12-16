# Phase 3: Transactions

Add, edit and delete transactions (with undo), search and filter with infinite scroll, repeating transactions,
categorisation that suggests with a confidence badge and learns from your corrections, and custom categories.

## What was added

```
apps/web/src/features/transactions/
  TransactionsPage.tsx   filters, day-grouped list, infinite scroll, repeating section, floating add button
  TransactionForm.tsx    add/edit sheet: type, amount, description, date/time, method, category, tags, note, repeat
  useTransactionList.ts  pages through the API; ignores stale responses; reload keeps what is loaded
  filters.ts             filter state -> query string (pure, tested)
  groupByDay.ts          day groups, "Today / Yesterday / Mon, 7 Dec" (pure, tested)
apps/web/src/features/categories/CategoryManager.tsx   Settings: add, recolor, hide, delete categories
apps/web/src/components/Toast.tsx                       reusable toast kit (below)
apps/api/src/routes/transactions.ts   list/suggest/create/edit/delete/restore + recurring routes
apps/api/src/routes/categories.ts     list (adds missing defaults), create, edit, delete
apps/api/src/services/keywords.ts     built-in merchant keywords for India
apps/api/src/services/categorizer.ts  suggestCategory: rule > learned > keyword, with confidence
apps/api/src/services/recurringTx.ts  due occurrences for repeating transactions
```

## Categorisation
Order of trust, each with a confidence badge:

| Source | Confidence | Row state |
|---|---|---|
| Your rule ("contains swiggy") | 95% | categorized |
| Learned from your corrections: same merchant | 90% | categorized |
| Learned: same brand word, different wording ("SWIGGY ORDER" taught, now "SWIGGY DINNER") if everything you taught for that brand agrees | 80% | categorized |
| Built-in keyword (Swiggy, Zomato, Uber, BigBasket, Netflix, IRCTC, LIC and about 200 more) | 60-85% | **suggested, asks you to confirm** |
| Nothing | none | needs a category |

- Keywords respect direction: "salary" only matches money in, so a salary *debit* is not called income.
- Matching is whole-word, so "ola" does not match inside "ABOLA TRADERS".
- Common words ("rent", "gas", "bar") score lower than brand names.
- Choosing or confirming a category teaches Ledgerly and applies to that merchant's other uncategorized rows.
- Editing a transaction without touching its category does not silently confirm a suggestion.
- The same engine runs on CSV import, so imported rows now arrive with suggestions too.
- **AI fallback for unknown merchants is not built.** The spec marks it optional; it would send merchant text to an
  external model, so it needs a deliberate privacy decision. It belongs with the insights phase.

## Categories
36 built-in categories now cover everything in the brief. The original 16 kept their names so existing data is
untouched; "Food Delivery", "Chai & Snacks", "Fuel", "Gym & Fitness", "EMI & Loans", "Refunds" and the rest are added to
existing accounts the next time categories load. Mapping to the brief: Rent = Rent & Housing, Electricity/Water/Gas =
Utilities & Bills, Wi-Fi/Mobile Recharge = Internet & Recharge, Entertainment/Movies = Entertainment, Health/Medical = Health,
Education/Courses = Education.

- Built-in categories can be hidden or recolored, not renamed or deleted.
- Custom categories have a name, icon (24 choices), color (10 swatches or automatic) and an income flag. Deleting one sends its transactions back to "needs a category".
- Hidden categories disappear from pickers but stay on past transactions.

## API
- `GET /transactions` filters: `q`, `month`, `from`/`to`, `categoryId` (or `none`), `type`, `method`, `min`/`max` (paise, size of the amount), `tag`, `accountId`, `needsReview`, `sort`. With `limit` and `cursor` it returns `{ items, nextCursor, total, totals }`, where `totals` cover everything matched, not just the loaded page. Without `limit` it returns the plain array older screens expect.
- `GET /transactions/suggest?description=&type=` returns `{ categoryId, source, confidence }`.
- `POST /transactions` takes the richer entry (and the old signed-amount shape). `repeat: { cadence }` makes the entry the first occurrence of a repeating transaction.
- `DELETE /transactions/:id` returns the deleted row; `POST /transactions/restore` puts it back with the same id. That is the Undo.
- `POST /recurring/run?today=` creates what has fallen due. Each occurrence has a fixed dedupe hash, so calling it twice, or from two tabs, never duplicates. Capped at 60 per template per call.

## UI notes
- **List:** grouped by day with a net total per day; grouping is switched off when sorting by amount. Day groups use `content-visibility: auto`. This is infinite scroll plus browser-skipped rendering, not a windowed virtual list; it holds up for thousands of rows but a true virtualiser is on the performance list.
- **Toast kit:** slide and fade in, progress bar, pause on hover or focus, swipe right to dismiss, one Undo button, max three stacked. Reduced motion gets a plain fade.
- **Phones:** floating add button above the tab bar; add/edit is a bottom sheet.
- Search ignores the date range (it looks through all time), as before.

## Not in this phase
- Receipt photos: "receipt note" is text only.
- Bulk select and bulk edit.
- Merging "transfer between my accounts" pairs.
- Main bundle is about 510 kB (about 160 kB gzipped). Lazy-loading routes belongs to the performance phase.
