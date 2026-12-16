// The highlight on a pill switcher (.seg) slides from the old choice to the new one. One listener covers
// every switcher in the app. It animates only a transform, so it stays smooth while the screen redraws.
import { motionOn } from "./motion";

export function startSegSlide() {
  const before = new WeakMap<Element, DOMRect>();
  const chosen = (seg: Element) => seg.querySelector("input:checked")?.parentElement;

  // Note where the highlight is just before the choice changes.
  const remember = (e: Event) => {
    const seg = (e.target as Element).closest?.(".seg");
    const label = seg && chosen(seg);
    if (seg && label) before.set(seg, label.getBoundingClientRect());
  };
  document.addEventListener("pointerdown", remember, true);
  document.addEventListener("keydown", remember, true);

  // "click", not "change": when a choice is stored in the page address, the browser never sends "change".
  document.addEventListener(
    "click",
    (e) => {
      const input = e.target as HTMLInputElement;
      if (input.type !== "radio") return;
      const seg = input.closest(".seg");
      const label = input.parentElement;
      const was = seg && before.get(seg);
      if (!was || !label || !motionOn()) return;
      const now = label.getBoundingClientRect();
      label.animate(
        [{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px) scaleX(${was.width / now.width})` }, { transform: "none" }],
        { duration: 320, easing: "cubic-bezier(0.32, 0.72, 0, 1)", pseudoElement: "::before" },
      );
    },
    true,
  );
}
