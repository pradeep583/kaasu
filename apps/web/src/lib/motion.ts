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

/** Set by the battery watcher below. */
let lowBattery = false;

/**
 * "calm" on weaker phones, with Data Saver, or on a low battery that isn't charging: the same screens with
 * fewer extras (no endless shimmer or pulsing). It never overrides the person's own on/off choice.
 */
export function motionLevel(): "full" | "calm" {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const weak = (nav.deviceMemory ?? 8) <= 3 || (nav.hardwareConcurrency ?? 8) <= 4;
  return weak || nav.connection?.saveData === true || lowBattery ? "calm" : "full";
}

function apply() {
  const on = motionOn();
  document.documentElement.dataset.motion = on ? "on" : "off";
  document.documentElement.dataset.motionLevel = motionLevel();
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
  type Battery = EventTarget & { level: number; charging: boolean };
  void (navigator as Navigator & { getBattery?: () => Promise<Battery> }).getBattery?.().then((b) => {
    const check = () => { lowBattery = b.level <= 0.2 && !b.charging; apply(); };
    b.addEventListener("levelchange", check);
    b.addEventListener("chargingchange", check);
    check();
  }).catch(() => undefined);
  window.matchMedia(DEVICE).addEventListener("change", apply);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useMotionOn = () => useSyncExternalStore(subscribe, motionOn);
/** Same name as the library's hook, but it follows the app's switch. */
export const useReducedMotion = () => !useMotionOn();
