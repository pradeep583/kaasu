# Phase 1: theme system and core data layer

Scope of this phase from the spec: the design-token theme system (section 1) and the data models the later
screens depend on (deliverable 1). Screens for Subscriptions, Transactions, Analytics, Goals and the rest come in
later phases and build on what is here.

## Theme system

```
apps/web/src/themes/
  types.ts            token contract: CORE keys (required) and STYLE keys (optional), ThemeDef, defineTheme, derive
  defaults.ts         flat Material-like values every theme inherits unless it overrides them
  css.ts              turns theme definitions into scoped CSS rules
  registry.ts         import.meta.glob over definitions/*.ts; mode resolution (auto / light / dark)
  contrast.ts         WCAG contrast maths and the text pairs the UI draws
  ThemeProvider.tsx   injects the CSS, persists the choice, follows the system, cross-fades on change
  definitions/        glass, standard, amoled, neobrutal, minimal, neon  (one file each)
apps/web/src/surfaces.css   every surface, control and motion rule, written only against tokens
apps/web/src/components/ThemePicker.tsx   Settings > Appearance, with live previews
```

### How a theme works
- A theme file default-exports `defineTheme({ id, label, blurb, order, modes: { light?, dark? } })`.
- Core tokens (palette, text colors) are required for every mode. Style tokens (blur, radius, shadow, press and
  hover transforms, fonts, backdrop) are optional and fall back to `defaults.ts`.
- `css.ts` emits one rule per theme and mode: `[data-theme="neon"][data-mode="dark"]{--paper:...}`. Because it
  is scoped by attribute, a preview card can wear a theme without changing the page.
- Components never name a theme. `surfaces.css` reads `--glass`, `--blur`, `--shadow`, `--r-btn`, and so on, so a
  flat theme gets solid cards and a glass theme gets frosted ones from the same selectors.

### Add a theme
Create `apps/web/src/themes/definitions/<name>.ts`. Nothing else: no registration, no CSS. The picker, the
contrast tests and the CSS generator all pick it up. `npm test -w @fin/web` fails if any text pair drops below 4.5:1.

### Behaviour
| Requirement | How it is met |
|---|---|
| Persist the choice | `localStorage["ledgerly.theme"]`, synced across tabs |
| System dark/light by default | mode `auto` follows `prefers-color-scheme`, but only between modes the theme ships |
| No flash on load | an inline script in `index.html` sets `data-theme`, `data-mode` and the page color before first paint; the provider removes it once it takes over |
| Smooth change, no layout shift | the View Transitions API cross-fades the whole page; browsers without it get a 350ms color fade. Only colors and shadows change. Thick borders are drawn with inset shadows, so box sizes never change |
| Reduced motion | no cross-fade; the change is instant |
| Reduce transparency / more contrast | glass tokens collapse to solid surfaces |

### Themes shipped
| Theme | Modes | Character |
|---|---|---|
| Glass | light, dark | frosted layers over a soft glow, pill buttons, springy press |
| Standard | light, dark | flat, soft elevation |
| AMOLED Dark | dark | `#000` page, white text, hairlines |
| Neo-Brutal | light | thick outlines, hard offset shadows, translate-on-press |
| Minimal Light | light | white, hairlines, light type, no shadows |
| Neon | dark | cyan and magenta glow, faint grid |

Known limits: display fonts differ per theme (Bricolage Grotesque, Space Grotesk), all loaded up front so a
switch does not wait on the network, but headings can re-wrap slightly. Contrast tests cover the opaque text
pairs; text drawn over translucent glass is not measured.

## Data layer

Migration `20261209124649_phase1_data_layer`. Everything is additive: new columns are optional or defaulted, so
existing data and routes are untouched.

| Model | Change |
|---|---|
| `Transaction` | `method` (UPI/CARD/CASH/BANK), `tags[]`, `note`, `occurredAt` (time of day), `recurringId` |
| `Category` | `color`, `hidden`, `isCustom` |
| `Subscription` | `source` (DETECTED/MANUAL), `method`, `categoryId`, `reminderDays`, `notes`, `logoKey`, `domain`; status now also allows PAUSED; `Cadence` gains QUARTERLY |
| `RecurringTransaction` | new: template with cadence, next date, optional end date |
| `Goal` | new: name, icon, target, saved, deadline, achievedAt |
| `Iou` | new: counterparty, direction (OWED_TO_ME / I_OWE), amount, settled amount, due date |

Shared validation (`packages/shared`): `transactionEntrySchema` (type + positive amount, `signedAmount` decides the
stored sign), `categoryInputSchema`, `subscriptionInputSchema`, `recurringInputSchema`, `goalInputSchema`,
`iouInputSchema`, plus `CADENCE_PER_YEAR` for monthly/yearly cost maths. Money stays integer paise.

Not in this phase: API routes and UI for these models, split-expense groups, app lock and privacy mode, and the
AI insights. They arrive with their screens.

## Suggested next phases
2. Subscriptions: routes, logo picker with fallback chain, bottom-sheet form, renewals timeline, cancel suggestions
3. Transactions: add/edit/undo, filters, grouping, virtualised list, recurring, categoriser upgrades, custom categories
4. Dashboard and analytics: income vs expense, savings rate, trends, top merchants, insights
5. Goals, IOUs and splits, emergency fund, challenges
6. Motion kit (BottomSheet, Toast, Skeleton), app lock, privacy mode, backup, CSV/PDF export
