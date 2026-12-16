# Kaasu: the plan for a cleaner, smoother app

Checked on 14 December 2026. Screens were viewed in a phone-sized browser, speed was measured on an
Android emulator (not a real phone), and rate limits were tested with real requests.

## 1. Where the app stands

| Area | Today | Verdict |
|---|---|---|
| Look | 7 themes, several nearly the same | Too many, unevenly finished |
| Glass theme | Blue, purple and teal blurred blobs, gradient buttons | Reads as generated |
| Screens | Explanatory sentences everywhere, Settings about 10 screens long | Cluttered |
| Motion off | Every animation removed | Should be gentle, not dead |
| Speed | Taps answer quickly, a few actions stall | Fixable |
| Rate limiting | Present and working on the server | 4 gaps |

## 2. Design rules (what the platform guides agree on)

1. **Glass belongs only to things that float** (bottom bar, sheets, pop-ups), never to content cards.
   Apple says this directly.
2. **Bottom bar floats as a pill**, as in One UI 8.5 and iOS 26. Google keeps a short docked bar, so
   floating is a choice, and ours is already consistent with Samsung and Apple.
3. **One screen, one job.** Samsung's first principle is focusing on the task at hand.
4. **Reachable by thumb.** Main actions in the lower half of the screen.
5. **Motion is optional and never the only signal.** Apple says this too.
6. **Readable first:** text contrast at least 4.5:1.

### The "not AI-made" checklist
- No gradient blobs, gradient buttons or glows.
- One accent colour per theme. Other colour only when it means something (money in, over budget).
- No sentence under a page title unless the person would be lost without it.
- A card only when it groups things. Lists stay as lists.
- Three corner sizes (small, medium, pill), set by the theme and obeyed everywhere.
- No sparkle icons (today: "Suggest from last 3 months" in Budgets).
- Real empty states: one line and one button.

## 3. Themes: 7 down to 3 or 4

| Theme | Proposal | Why |
|---|---|---|
| Kaasu (light and dark) | **Keep**, the default | The most finished |
| AMOLED | **Keep** as "Black" | Saves battery on OLED screens |
| Custom accent colour | **Keep** | Personal without a new theme |
| Glass | **Rebuild** or remove | See below |
| Standard, Minimal | **Remove** | Look almost identical to Kaasu |
| Neon, Neo-Brutal | **Remove** | Glows and hard shadows work against "clean"; the bottom bar ignores their style |

**Rebuilt Glass:** plain neutral background with no blobs, solid cards, translucency only on the bottom
bar, sheets and toasts, one accent, flat buttons. Note: live blur cost about a quarter of the frames on
the emulator and was already turned off on the phone, so on Android this theme will look subtle.

Also to fix: one style sheet (`floating.css`) forces 28px corners on every theme, and Kaasu is described
as having "gold accents" while its light mode is black.

## 4. Where to keep what

| Screen | Change |
|---|---|
| **Home** | Merge "Spent this month" and "Safe to spend" into one top card. Keep the four shortcuts. Below: this week, then upcoming bills. |
| **Activity** | Drop the subtitle. One line per transaction: category icon, clean name, amount. Tap to change category. "UPI/ZOMATO ORDER 88123" becomes "Zomato". |
| **Add** | Keep as it is. It was just redone. |
| **Charts** | Month picker in the header. One summary card instead of four boxes. |
| **Budgets** | Show only categories with a budget or spending; "Add budget" for the rest. |
| **Settings** | A short menu: Look, Security, Accounts and categories, Reminders, Your data, Help. Each opens its own page. Delete account moves to the bottom of Your data. |

## 5. Animations: three levels instead of on/off

| | Full | Reduced (the switch is off, or the phone asks) |
|---|---|---|
| Screens and sheets | Slide, 250 to 350 ms | Fade, 120 ms |
| Buttons | Shrink slightly | Colour change |
| Selected pill | Slides | Cross-fades |
| Toast | Slides from top | Fades |
| Coin after saving | Drops and flips | Small coin fades in and out |
| Coin loader | Coins drop on a loop | Still stack, quote fades in |

Today `styles.css` sets `animation: none` and `transition: none` on everything, and `lib/motion.ts`
tells the animation library to skip. Both change. No new switch is needed.

## 6. Speed

### Measured (emulator, one run each)

| Action | Longest stall, motion on | Motion off |
|---|---|---|
| Open a dropdown | **534 ms** | 33 ms |
| Switch to Activity | **206 ms** | 72 ms |
| Open More | 131 ms | 46 ms |
| Open Add | 81 ms | 120 ms |
| Switch pills | 34 to 45 ms | 32 to 37 ms |

First response to a tap was 11 to 34 ms. The app's window took 2.5 to 3.7 s to appear from cold, and the
first saved screen painted about 0.8 to 1.8 s after the page started. How long the database takes to be
ready was not measured in this run.

### Targets
- No stall over 100 ms on any tap.
- First usable screen within 2 s of tapping the icon.
- Test on a real mid-range phone before calling it done.

### Work
1. Repeat the dropdown and Activity measurements several times, then profile them.
2. Draw only the transactions that are on screen.
3. Animate only position and opacity.
4. Ship only the Latin fonts (Greek, Cyrillic and Vietnamese files add size, not speed).
5. If startup is still slow: replace the in-browser database with native SQLite. Large job, do it last.

## 7. Rate limiting

### Tested with real requests

| Limit | Set to | Result |
|---|---|---|
| Sign-in and password routes | 50 per 15 minutes | Blocked from request 51 |
| Imports and restore | 30 per 15 minutes | Blocked from request 31 |
| Everything | 300 per minute | Blocked at request 301 in total |
| Faking the sender address | | Still blocked |

### Gaps to fix before putting the server online
1. **Behind a hosting proxy, everyone would share one limit**, because `trust proxy` is not set.
2. **Sign-in is loose:** 50 tries per address, successful ones included, and nothing per account.
   Change to 10 failed tries per email and address.
3. **The blocked message is lost:** the sign-in limiter replies in plain text, so the app can only say
   "Request failed (429)".
4. **No automated test**, so a change could remove a limit unnoticed.

Counts are held in memory: they reset on restart and are not shared between several servers. Fine for one.

**Android app:** no request limits, on purpose, since it has no network server. The PIN lock signs you
out after 5 wrong tries. The password sign-in has no try limit on the phone; add a short delay after
repeated failures.

## 8. Features that would set it apart

The popular Indian trackers (axio, Moneyview) read SMS automatically, and reviews note they earn from
loans. Kaasu's angle: **automatic and private, with no ads and no loan offers.**

| Order | Feature | Why |
|---|---|---|
| 1 | Automatic backup | Losing the phone must not lose the data |
| 2 | Suggest a transaction from a payment notification | Removes typing, the main reason people quit |
| 3 | Clean merchant names | Makes every list and chart readable |
| 4 | Share a PDF statement straight into Kaasu | Import in two taps |
| 5 | Home screen widget: safe to spend, and + | Useful without opening the app |
| 6 | Monthly recap card | Shareable, demos well |
| 7 | Tamil and Hindi | Few finance apps do it well |

## 9. Order of work

| Phase | Contents | Done when |
|---|---|---|
| 1. Clean | Themes, checklist, Home, Activity, Budgets, Settings | Screenshots of every screen in every kept theme |
| 2. Feel | Three motion levels, stalls, fonts | No stall over 100 ms; reduced mode checked |
| 3. Safe | Rate limit gaps, phone sign-in delay, automatic backup | Tests fail if a limit is removed |
| 4. Stand out | Features 2 to 6 | Tried on a real phone by a few people |

## Sources
- [Apple: Materials](https://developer.apple.com/design/human-interface-guidelines/materials.md)
- [Apple: Motion](https://developer.apple.com/design/human-interface-guidelines/motion.md)
- [Apple: Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass.md)
- [Galaxus design system: reduced motion](https://www.galaxus.ch/designsystem/foundations/motion/accessibility-and-reduced-motion-design) (the fade timing; not an Android or Apple rule)
- [Indian expense tracker comparison](https://www.moonproduct.tech/insights/best-expense-tracker-app-india/) and [another](https://moneyview.in/insights/best-personal-finance-management-apps-in-india) (written by vendors, read with care)

The Samsung, Google and OnePlus points come from earlier searches in this project, mostly news coverage
rather than official guides.
