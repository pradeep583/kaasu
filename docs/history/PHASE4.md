# Phase 4: Dashboard, analytics and insights

## What was added

```
apps/api/src/services/analytics.ts   monthly totals, categories, trend, merchants, averages (pure, tested)
apps/api/src/services/insights.ts    insight rules and weekly/monthly recaps (pure, tested)
apps/api/src/routes/analytics.ts     GET /analytics/summary, GET /analytics/insights
apps/web/src/features/analytics/     Analytics page, donut, bar and line charts, insight list
apps/web/src/lib/useCachedApi.ts     keeps the last good answer for when the server is unreachable
apps/web/src/components/Skeleton.tsx loading placeholders
```

## Screens
- **Dashboard:** balance, money in and out, left over and savings rate; a spending strip by category; the three most urgent insights.
- **Analytics** (new tab): month picker, spent / savings rate / daily average / biggest expense, category donut, top five places you paid, six months of money in vs out (with a table view), amount left over each month, all insights, weekly and monthly recap.

## How numbers are counted
- The **Transfers** category is left out of income and spending (it still counts in your balance).
- Daily average for the current month uses spending up to today divided by days elapsed.
- Monthly totals include future-dated entries in that month, matching the Transactions page.
- The month-to-date recap compares against the same days of last month.

## Insights: rules, not a language model
Every card comes from a rule you can check against your own numbers. Nothing leaves your server.

| Insight | Rule |
|---|---|
| Budget | 80% used (warning), exactly used (note), over (urgent) |
| Possible double charge | same merchant and amount, ₹50 or more, twice on one day, last 45 days |
| Unusual spend | at least ₹500 and 2.5× your usual for that category, needs 4 earlier spends |
| Price rise | a subscription's latest amount is above the previous one |
| Upcoming charges | recurring items expected in the next 14 days |
| Saving tips | trim your largest flexible category by 20%; savings rate against 20%; small subscriptions above 5% of income |

"Predicted upcoming expenses" means those recurring items. It does not forecast everyday spending.

**Optional AI:** not built. An LLM could rewrite the recap in friendlier words or categorise unknown merchants, but it needs
an API key and sending your aggregates to a third party, so it should be an opt-in you decide on.

## Charts
- The donut shows up to five categories plus "Everything else". Your five biggest categories of all time keep the same color every month.
- Chart colors are a fixed set checked for color-blind separation in light and dark. They do not change with the theme.
- Every value is reachable without color: the donut has a labelled list, the bar chart a table, and charts respond to keyboard focus.

## Offline
The Dashboard and Analytics keep their last successful data on the device and show it, with a notice, if the server
can't be reached while you're signed in. It is cleared when you sign out. This does not make the whole app work offline:
opening it fresh without the server still lands on sign-in.

## Not in this phase
- Choosing arbitrary date ranges for analytics (month only).
- Notifications for budget warnings.
- Lazy-loading routes: the main bundle is about 526 kB (172 kB gzipped); this belongs to the performance phase.
