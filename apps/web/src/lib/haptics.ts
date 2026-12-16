/**
 * Touch feedback, kept rare on purpose: saving or deleting something, and the moment a swipe is far enough
 * to count. Moving around the app never vibrates. People can switch it off in Settings.
 */
import { nativePlugins } from "./native";

const KEY = "ledgerly.haptics";
export const hapticsOn = () => localStorage.getItem(KEY) !== "off";
export const setHaptics = (on: boolean) => localStorage.setItem(KEY, on ? "on" : "off");

const quiet = () => typeof window === "undefined" || !hapticsOn() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function buzz(pattern: number) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator && window.matchMedia("(pointer: coarse), (hover: none)").matches) navigator.vibrate(pattern);
}

/** A swipe has gone far enough that letting go will act. */
export function hapticSelection() {
  if (quiet()) return;
  const h = nativePlugins()?.Haptics;
  if (h) void h.impact({ style: "LIGHT" }).catch(() => {});
  else buzz(5);
}

/** Something was saved or removed. */
export function hapticSuccess() {
  if (quiet()) return;
  const h = nativePlugins()?.Haptics;
  if (h) void h.impact({ style: "LIGHT" }).catch(() => {});
  else buzz(10);
}
