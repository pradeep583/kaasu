# Kaasu UI and UX rules

Keep these in mind for any screen change. They exist so the app stays calm, fast and consistent.

## Principles
- **Calm first.** One accent colour. Show what the person needs now; the rest is one tap away. A list row is one line plus, at most, one quiet second line.
- **Say it once.** Don't show the same thing in two places on one screen (for example a "coming up" strip and a full list). Merge them.
- **Icons for repeated labels.** A small icon (recurring, loan, goal) beats a text pill on every row. Put the full name in details, forms and reports.
- **Inline validation.** Errors for a field appear under that field, never in a toast.
- **Toasts are for results of actions** (saved, deleted, failed): compact, one line, small icon, at most two at once, same message deduplicated, Undo where the action can be undone. Errors stay longer.
- **Confirm what is destructive,** and say what happens to linked data (for example a loan's transactions).
- **Privacy.** The eye hides amounts. Showing them again asks for the fingerprint or PIN when an app lock is set.

## Layout and touch
- 16px body text, tap targets of at least 44px, one column on phones.
- Home order: this month's summary, things needing action, quick links, coming up, recent, budgets under most pressure, where it went, insights, net worth. Cap each list (3 to 4 items) and link to the full page.
- Amounts use tabular numbers and Indian grouping (₹1,23,456.50).

## Motion and smoothness
- Animate only `transform` and `opacity` (and short colour changes). No layout animation, no live backdrop blur on phones.
- No infinite decorative animation; respect the motion setting and `prefers-reduced-motion`.
- Soft tinted fills and no heavy shadows on inputs and pickers. See [SMOOTHNESS.md](SMOOTHNESS.md).

- Motion adapts: calm on weak devices, answers the data (coin size, breathing budget bars, goal finish note).

## Components to reuse
`Popup`, `OptionSheet`, `Select`, `CategoryPicker`, `DateField`, `MoneyInput` and `AmountField`, `Dialog` (`askConfirm`), `BottomSheet`, `Toast` (`useToast`), `SourceBadge`, `AccountPick`.
