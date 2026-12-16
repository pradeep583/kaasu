import { contrast } from "./contrast";
import type { Mode, Tokens } from "./types";

/** What a person can change on top of any theme. Unset means "as the theme designed it". */
export interface Custom {
  /** Buttons, links and highlights. */
  accent?: string;
  /** The soft colored light behind glass. */
  glow?: string;
  /** Blur strength in px; 0 turns the glass blur off. */
  blur?: number;
  /** Card corner radius in px. */
  radius?: number;
}

const HEX = /^#[0-9a-f]{6}$/i;
const KEY = "ledgerly.theme.custom";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
export const mix = (a: string, b: string, amount: number) => toHex(rgb(a).map((v, i) => v + (rgb(b)[i]! - v) * amount));
const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(", ")}, ${a})`;

/**
 * Darken (light mode) or lighten (dark mode) a chosen color just enough that it is readable as text
 * on both the page and cards. Someone who picks pale yellow still gets legible links.
 */
export function readable(color: string, backgrounds: string[], mode: Mode): string {
  const toward = mode === "light" ? "#000000" : "#ffffff";
  for (let step = 0; step <= 20; step++) {
    const c = mix(color, toward, step / 20);
    if (backgrounds.every((bg) => contrast(c, bg) >= 4.5)) return c;
  }
  return toward;
}

/** CSS variables to set on top of the theme. */
export function customVars(custom: Custom, tokens: Tokens, mode: Mode): Record<string, string> {
  const out: Record<string, string> = {};

  if (custom.accent && HEX.test(custom.accent)) {
    const bank = readable(custom.accent, [tokens.sheet, tokens.paper], mode);
    const light = mix(bank, "#ffffff", 0.2);
    const onBank = contrast("#ffffff", bank) >= contrast("#0b1020", bank) ? "#ffffff" : "#0b1020";
    // The gradient's lighter stop must still carry the button text.
    const top = contrast(onBank, light) >= 4.5 ? light : bank;
    Object.assign(out, {
      bank,
      "bank-2": light,
      "on-bank": onBank,
      "primary-bg": `linear-gradient(180deg, ${top}, ${bank})`,
      "primary-shadow": `inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 6px 16px -6px ${alpha(bank, 0.7)}`,
      "primary-shadow-hover": `inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 12px 26px -8px ${alpha(bank, 0.75)}`,
      "focus-ring": `0 0 0 4px ${alpha(bank, 0.25)}`,
      "mark-filter": `drop-shadow(0 4px 8px ${alpha(bank, 0.4)})`,
      "bar-ok": `linear-gradient(90deg, ${top}, ${bank})`,
    });
  }

  if (custom.glow && HEX.test(custom.glow)) {
    const strength = mode === "light" ? 0.6 : 0.42;
    // Three neighbouring shades so the background keeps some depth.
    const spots: [string, string][] = [
      [custom.glow, "46% 42% at 16% 14%"],
      [mix(custom.glow, "#b070ff", 0.55), "40% 38% at 86% 22%"],
      [mix(custom.glow, "#28d6b8", 0.55), "46% 44% at 68% 90%"],
    ];
    out.backdrop = spots.map(([c, at]) => `radial-gradient(${at}, ${alpha(c, strength)}, transparent 72%)`).join(",");
  }

  if (custom.blur !== undefined) out.blur = custom.blur <= 0 ? "none" : `blur(${Math.min(40, custom.blur)}px) saturate(180%)`;

  if (custom.radius !== undefined) {
    const r = Math.max(0, Math.min(32, custom.radius));
    Object.assign(out, { "r-md": `${r}px`, "r-lg": `${Math.round(r * 1.33)}px`, "r-sm": `${Math.round(r * 0.66)}px`, "r-btn": r >= 14 ? "999px" : `${Math.round(r * 0.66)}px` });
  }
  return out;
}

/** Every variable customVars can set, so switching back removes them. */
export const CUSTOM_VAR_NAMES = ["bank", "bank-2", "on-bank", "primary-bg", "primary-shadow", "primary-shadow-hover", "focus-ring", "mark-filter", "bar-ok", "backdrop", "blur", "r-md", "r-lg", "r-sm", "r-btn"];

export function readCustom(): Record<string, Custom> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return all && typeof all === "object" ? all : {};
  } catch {
    return {};
  }
}
export function writeCustom(all: Record<string, Custom>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* not remembered, still applied */
  }
}
