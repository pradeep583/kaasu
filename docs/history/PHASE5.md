# Phase 5: Goals, challenges, splits and IOUs

## What was added

```
apps/api/src/services/goals.ts    goal projections, emergency fund, streaks, challenges (pure, tested)
apps/api/src/services/splits.ts   bill splitting and per-person balances (pure, tested)
apps/api/src/routes/planning.ts   /goals, /challenges, /ious, /overall-budget
apps/web/src/features/goals/      Goals page (Savings, No-spend, Friends tabs) and the overall budget card
prisma migration phase5_goals_splits
```

## Screens
- **Goals → Savings:** goals with a progress ring, suggested monthly amount and projected finish date; the emergency fund.
- **Goals → No-spend:** current and best streak, and a 7, 14 or 30 day challenge.
- **Goals → Friends:** split a bill, note money lent or borrowed, record part payments, settle up per person.
- **Budgets:** an overall monthly limit above the category limits. The Dashboard compares spending to it, and insights warn at 80% and when over.
- **Phones:** the bottom bar is now Dashboard, Transactions, Analytics, Goals and More.

## Rules
| Thing | How it's worked out |
|---|---|
| Suggested monthly amount | what's left ÷ months to the deadline, or ÷ 12 without one |
| Projected finish | your average contribution over the last 90 days |
| Essential monthly spend | middle value of the last three full months: rent, groceries, utilities, internet, health, transport, fuel, EMIs, insurance, education |
| No-spend day | no spending apart from rent, bills, EMIs, insurance, subscriptions, family support, investments, savings and transfers |
| Equal split | to the paisa; spare paise go to your friends' shares |

## Worth knowing
- Adding money to a goal only records it. It doesn't move money or create a transaction.
- Splits and IOUs don't create transactions either, so a bill you paid isn't counted twice.
- If a friend paid a bill, only what *you* owe them is recorded.
- Friends are matched by name, ignoring capital letters.
- Streaks count days with nothing recorded as no-spend; the screen warns when your latest entry is more than three days old.
- Amounts stop at ₹2 crore because paise are stored as a 32-bit integer.

## Left for Phase 6
Bill reminders and notifications, CSV/PDF export, backup and restore (the JSON export now includes goals, IOUs and
challenges, but there is no restore yet), app lock, privacy mode, the animation kit, and performance work: the main bundle
is about 555 kB (180 kB gzipped) and routes are not lazy-loaded.
