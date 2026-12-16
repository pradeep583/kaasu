# Phase 2: Subscriptions

You can now add, edit, pause and delete your own subscriptions. They sit alongside the ones Ledgerly detects
from your statements, with a renewals timeline, "due in X days" badges, monthly and yearly totals, and cancel suggestions.

## What was added

```
apps/web/src/features/subscriptions/
  SubscriptionsPage.tsx   totals, Ways to save, Coming up timeline, filterable list
  SubscriptionForm.tsx    add/edit form with validation; delete with a two-step confirm
  LogoPicker.tsx          searchable grid of popular services, plus "use a custom name"
  ServiceLogo.tsx         logo fallback chain (below)
  logo-data.ts            GENERATED: 16 bundled brand SVGs (scripts/build-logos.mjs, from simple-icons, CC0)
  due.ts                  "Due today / in 5 days / In 3 weeks" wording and date parts
  subscriptions.css       feature styles, tokens only
apps/web/src/components/BottomSheet.tsx   reusable: bottom sheet on phones, centered dialog on wide screens
apps/api/src/routes/subscriptions.ts      GET /overview, POST /, PATCH /:id, DELETE /:id
apps/api/src/services/subscriptions.ts    cycle maths, overview, cancel suggestions (pure, tested)
packages/shared                           SERVICE_CATALOG (29 services), matchService, subscriptionCosts, overview types
```

### Logo fallback chain
1. **Bundled SVG** for 16 services with an open icon: Netflix, YouTube, YouTube Music, Apple TV+, Spotify, Apple Music,
   Jio, Airtel, Zomato, Swiggy, Claude, iCloud, Dropbox, Notion, Duolingo, PlayStation.
2. **Logo API by domain** for the rest (Prime Video, Hotstar, Adobe, LinkedIn and others have no open icon).
   This asks Google's favicon service for the service's website icon, so that service's *domain* (never your
   data) leaves the device. The browser caches the image, and domains that fail are remembered in
   `localStorage` so they are not retried.
3. **Initials avatar** with a color generated from the name. Always works offline.

Brand marks belong to their owners and are used only to identify the service.

### API
- `GET /api/subscriptions/overview?today=YYYY-MM-DD` returns tracked and detected subscriptions merged, totals, and suggestions.
  `today` is the browser's local date so due dates are right in India before 5:30am (UTC would be a day behind).
- A past due date on an active subscription rolls forward by whole billing cycles on read (it is assumed paid). Paused
  and cancelled ones keep their date. Nothing is written by reading.
- A detected subscription you already track is hidden, matched by name and catalog aliases.
- Names are unique per user (409 "You already track X"). Editing the amount records the previous one, which drives the price-rise flag.
- Subscriptions are included in the JSON export.

### Cancel suggestions (rules, not AI)
| Kind | When |
|---|---|
| Overlap | two or more active services in video, music, AI, cloud, gaming or food. Phone plans, productivity and learning apps are excluded on purpose |
| Price rise | the amount changed from the previous one |
| No recent charge | a tracked subscription has no matching transaction in the last two billing cycles of your imported data. This is a hint: it may be paid from an account you have not imported |

"Unused" cannot be known without usage data, so it is not claimed. The AI-written insights in the spec belong to the analytics phase.

## Not in this phase
- Reminders only store "remind me N days before". No notification is sent yet; that comes with the notifications work.
- No undo toast on delete (a two-step confirm is used). The toast kit is in the motion phase.
- Reordering and shared-element transitions to a detail view are in the motion phase.
