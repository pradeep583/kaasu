/**
 * The one switch for animations. It sets `data-motion="on|off"` on the page (CSS follows that) and the
 * animation library (see MotionRoot) follows: off means gentle fades with nothing moving. Until you choose, it follows the device's
 * "reduce motion" setting.
 */
import { useSyncExternalStore } from "react";

const KEY = "ledgerly.motion";
const DEVICE = "(prefers-reduced-motion: reduce)";
const listeners = new Set<() => void>();
let chosen: boolean | null = null; // also holds the choice if storage is unavailable

export function motionOn(): boolean {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "on") return true;
    if (saved === "off") return false;
  } catch {
    /* fall through */
  }
  return chosen ?? !window.matchMedia(DEVICE).matches;
}

function apply() {
  const on = motionOn();
  document.documentElement.dataset.motion = on ? "on" : "off";
  listeners.forEach((l) => l());
}

export function setMotion(on: boolean) {
  chosen = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* not remembered, still applied */
  }
  apply();
}

/** Call once, before the first screen is drawn. */
export function startMotion() {
  apply();
  window.matchMedia(DEVICE).addEventListener("change", apply);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useMotionOn = () => useSyncExternalStore(subscribe, motionOn);
/** Same name as the library's hook, but it follows the app's switch. */
export const useReducedMotion = () => !useMotionOn();
