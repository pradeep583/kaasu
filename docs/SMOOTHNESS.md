# Smooth transitions: how Kaasu does it

A guide for giving another app the same feel. Written for a developer or an AI coding assistant working on a React or web app (including one wrapped with Capacitor). The CSS works in any web stack.

**For an AI assistant:** read the app's existing components first. Apply these patterns to its own class names and colours. Do not copy Kaasu's look, and do not add a library where plain CSS will do.

---

## 1. The rules that matter most

1. **Animate only `transform` and `opacity`.** Never animate width, height, top, left, margin or box-shadow. Those redraw the layout and stutter on phones.
2. **No live blur on phones.** `backdrop-filter` over scrolling content cost us about a quarter to a third of frames on a test emulator, so we removed it. Use a near-solid background (`rgba(..., 0.95)`) with a soft shadow.
3. **Quick to start, soft to land.** Ease-out curves, short durations.
4. **Don't redraw React for things that move.** Scroll and drag handlers change the DOM directly (`setAttribute`, `style.transform`).
5. **Content does not animate as you scroll.** Fade-in-on-scroll makes an app feel slow.
6. **One switch turns movement off** and follows the device's "reduce motion" setting.

## 2. Timing and easing

| Use | Duration | Easing |
|---|---|---|
| Press feedback | 120–150 ms | `ease-out` |
| Small fades | 150–200 ms | `cubic-bezier(0.2, 0, 0, 1)` |
| Page enter | 380 ms | `cubic-bezier(0.22, 1, 0.36, 1)` |
| Bottom sheet open / close | 360 / 260 ms | `cubic-bezier(0.32, 0.72, 0, 1)` |
| Springy press, tab pop | 300–400 ms | `cubic-bezier(0.34, 1.56, 0.64, 1)` |

```css
:root {
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-sheet: cubic-bezier(0.32, 0.72, 0, 1);
  --spring: cubic-bezier(0.34, 1.56, 0.64, 1);
}
```

## 3. Page transitions

A new page slides in from the side you are heading to, and its blocks arrive one just after another.

```tsx
// Tabs further right slide in from the right, earlier tabs from the left.
const position = TABS.findIndex((t) => t.path === pathname);
const last = useRef(position);
const direction = useRef("nav-fwd");
if (position !== last.current) {
  direction.current = position < last.current ? "nav-back" : "nav-fwd";
  last.current = position;
}

// The key makes the animation play again on every page change.
<div key={pathname} className={`page ${direction.current}`}><Outlet /></div>
```

```css
.page.nav-fwd  { --enter-x: 32px; }
.page.nav-back { --enter-x: -32px; }
.page.nav-fwd > *, .page.nav-back > * { animation: page-enter 0.38s var(--ease-out) backwards; }
.page > :nth-child(2)     { animation-delay: 45ms !important; }
.page > :nth-child(3)     { animation-delay: 90ms !important; }
.page > :nth-child(n + 4) { animation-delay: 135ms !important; }  /* cap it, never a long queue */
@keyframes page-enter { from { opacity: 0; transform: translate3d(var(--enter-x, 0), 0, 0); } }
```

## 4. Bottom sheets

Uses the `motion` library (`npm i motion`).

```tsx
<AnimatePresence>
  {open && (
    <>
      <motion.div className="backdrop" onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }} />
      <motion.div className="sheet"
        initial={{ transform: "translate(0%, 100%)" }}
        animate={{ transform: "translate(0%, 0%)" }}
        exit={{ transform: "translate(0%, 100%)", transition: { duration: 0.26 } }}
        transition={{ type: "tween", duration: 0.36, ease: [0.32, 0.72, 0, 1] }} />
    </>
  )}
</AnimatePresence>
```

What makes it feel right:

- Animate the full `transform` string so the browser can keep it smooth while the app is busy.
- A drag handle: close if dragged more than 100 px or flicked faster than 500 px/s, and fade the backdrop while dragging.
- **Focus the first field only after the slide ends** (about 380 ms). Opening the keyboard during the slide causes a jump.
- Android Back and Escape close the top sheet first.

Popups and pickers need no library:

```css
.popup { animation: pop-rise 0.32s var(--ease-sheet); }
.scrim { animation: fade 0.2s ease-out; }
@keyframes pop-rise { from { opacity: 0; transform: translateY(28px) scale(0.98); } }
@keyframes fade { from { opacity: 0; } }
```

## 5. Tab bar and segmented switches

**Bottom tab highlight** slides between tabs. Render it only inside the active tab, with a shared `layoutId`:

```tsx
{isActive && (
  <motion.span layoutId="tab-pill" className="tab-pill"
    transition={{ type: "spring", stiffness: 430, damping: 34 }} />
)}
```

```css
.tab.active svg { animation: tab-pop 0.4s var(--spring); }
@keyframes tab-pop { from { transform: scale(0.7); } }
```

**Segmented switches** (radio buttons styled as pills, highlight drawn by `label::before`). One listener covers every switch in the app:

```ts
export function startSegSlide() {
  const before = new WeakMap<Element, DOMRect>();
  const remember = (e: Event) => {
    const seg = (e.target as Element).closest?.(".seg");
    const label = seg?.querySelector("input:checked")?.parentElement;
    if (seg && label) before.set(seg, label.getBoundingClientRect());
  };
  document.addEventListener("pointerdown", remember, true);
  document.addEventListener("keydown", remember, true);

  document.addEventListener("click", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.type !== "radio") return;
    const seg = input.closest(".seg");
    const label = input.parentElement;
    const was = seg && before.get(seg);
    if (!was || !label) return;
    const now = label.getBoundingClientRect();
    label.animate(
      [{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px) scaleX(${was.width / now.width})` },
       { transform: "none" }],
      { duration: 320, easing: "cubic-bezier(0.32, 0.72, 0, 1)", pseudoElement: "::before" },
    );
  }, true);
}
```

## 6. Press feedback

```css
button { -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.btn { transition: transform 0.3s var(--spring), border-radius 0.3s var(--spring); }
.btn:active { transform: scale(0.95); border-radius: 16px; }  /* pill squeezes into a rounder square */
.add-button:active svg { transform: rotate(90deg); }
```

## 7. Glass effects (optional, with its own switch)

Set `data-fx="on"` on `<html>`. None of these blur anything.

```css
/* Light on the rim of the glass */
[data-fx="on"] .sheet, [data-fx="on"] .popup {
  box-shadow: inset 0 1.5px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(255,255,255,.08),
              0 14px 34px -18px rgba(8,12,28,.5);
}

/* A band of light sweeps across once */
[data-fx="on"] .hero-card { position: relative; overflow: hidden; }
[data-fx="on"] .hero-card::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(105deg, transparent 35%, rgba(255,255,255,.28) 50%, transparent 65%);
  transform: translateX(-101%);
  animation: sheen 1.1s cubic-bezier(.4,0,.2,1) .25s both;
}
@keyframes sheen { to { transform: translateX(101%); } }

/* Liquid tab: stretches as it lands */
[data-fx="on"] .tab-pill { animation: liquid .55s cubic-bezier(.34,1.4,.5,1); }
@keyframes liquid { 0% { scale: 1; } 35% { scale: 1.34 .8; } 65% { scale: .92 1.07; } 100% { scale: 1; } }
```

**Touch glow:** on `pointerdown`, place a fixed `div` over the pressed button (same size and radius, `overflow: hidden`, `pointer-events: none`), put a radial-gradient circle where the finger is, animate it from `scale(0.25)` to `scale(1)` while fading over 520 ms, then remove it.

## 8. Gestures

**Swipe a row** (left to delete, right to edit), using `motion`: `drag="x"`, `dragDirectionLock`, `dragSnapToOrigin`, `dragElastic={0.7}`, act past 96 px, one light vibration when the finger crosses that point. Set `touch-action: pan-y` so vertical scrolling stays native. Swipe is a shortcut; tapping the row must reach the same actions.

**Pull to refresh:** passive touch listeners, move a small indicator with `el.style.transform` (no React state), trigger at 72 px.

**Bars that get out of the way:** on scroll, set `data-away="true"` on the bottom bar and let CSS translate it. Use a `{ passive: true }` listener.

```css
body { overscroll-behavior-y: contain; }
.scroll-list { overscroll-behavior: contain; }
```

## 9. Loading and saving

- **Show what you already know.** Keep the last answer for each request, draw it at once, then refresh quietly. Clear it after any change. This does more for smoothness than any animation.
- **Let the tap answer first.** `useDeferredValue` on filters lets the pill move before the list redraws.
- **Load pages on demand** with `React.lazy`, with a skeleton as the fallback.
- **Load only the font subsets you need.**
- **Haptics are rare:** save, delete, and a swipe reaching its point. Never for navigation.
- **Celebrate rarely:** once per achievement, under 2 seconds, tap to skip.

## 10. The "animations off" switch

Off means gentle fades with nothing moving, not a dead screen.

```ts
const on = localStorage.getItem("motion")
  ? localStorage.getItem("motion") === "on"
  : !matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.dataset.motion = on ? "on" : "off";
```

```css
[data-motion="off"] *, [data-motion="off"] *::before, [data-motion="off"] *::after {
  animation: none !important;
  transition-property: color, background-color, border-color, opacity !important;
  transition-duration: 120ms !important;
  transition-delay: 0s !important;
  scroll-behavior: auto !important;
}
[data-motion="off"] :is(.page, .popup) { animation: soft-fade .16s ease both !important; }
[data-motion="off"] button:active { transform: none !important; filter: brightness(.93); }
@keyframes soft-fade { from { opacity: 0; } }
```

With `motion`, wrap the app:

```tsx
<MotionConfig reducedMotion={motionOn ? "never" : "always"}>{children}</MotionConfig>
```

## 11. Order to apply it

1. Remove live blur and any layout-property animations.
2. Add the motion switch and the timing variables.
3. Press feedback.
4. Page transitions.
5. Sheets and popups.
6. Tab pill and segmented switches.
7. Cached data with quiet refresh.
8. Gestures.
9. Glass effects last.

Test on a real mid-range phone, not only on a computer. Some of the newer effects here (the `scale` property needs Chrome 104 or later, `:has` needs 105) do nothing on older Android WebViews, which is fine as long as nothing depends on them.

## Adaptive motion
- Timings are gentle, not slow: about 0.2s for taps, 0.3s for page and sheet changes. Only `transform` and `opacity` move.
- `data-motion-level="calm"` is set on the page for weak phones (few CPU cores or little memory), Data Saver, or a low battery that isn't charging. Calm mode drops the endless shimmer and pulsing; screens are otherwise the same. The person's own motion on/off switch always wins.
- Motion answers the data: the save coin is small for a chai and big for rent, budget bars breathe gently when near their limit, and a reached goal says how early or late it was.
