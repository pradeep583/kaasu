/**
 * The switch for glass effects: light sweeps, a liquid tab, glass edges and a glow where you touch.
 * Sets `data-fx="on|off"` on the page; the looks are in fx.css. Movement also needs animations on.
 */
import { useSyncExternalStore } from "react";
import { motionOn } from "./motion";

const KEY = "ledgerly.fx";
const listeners = new Set<() => void>();
let chosen = true; // also holds the choice if storage is unavailable

export function fxOn(): boolean {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === "on";
  } catch {
    /* fall through */
  }
  return chosen;
}

function apply() {
  document.documentElement.dataset.fx = fxOn() ? "on" : "off";
  listeners.forEach((l) => l());
}

export function setFx(on: boolean) {
  chosen = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* not remembered, still applied */
  }
  apply();
}

/** A soft light that spreads from your finger, kept inside what you pressed. */
function glow(e: PointerEvent) {
  if (!fxOn() || !motionOn()) return;
  const el = (e.target as Element).closest?.<HTMLElement>("button:not(:disabled), a.btn, .rail nav a, .quick a, .more-grid a");
  if (!el) return;
  const r = el.getBoundingClientRect();
  const box = document.createElement("span");
  box.className = "touch-glow";
  box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${getComputedStyle(el).borderRadius}`;
  const light = document.createElement("i");
  const size = Math.max(r.width, r.height) * 1.6;
  light.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
  box.append(light);
  document.body.append(box);
  light.animate([{ transform: "scale(0.25)", opacity: 1 }, { transform: "scale(1)", opacity: 0 }], { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  window.setTimeout(() => box.remove(), 540);
}

/** Call once, before the first screen is drawn. */
export function startFx() {
  apply();
  document.addEventListener("pointerdown", glow, { capture: true, passive: true });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useFxOn = () => useSyncExternalStore(subscribe, fxOn);
