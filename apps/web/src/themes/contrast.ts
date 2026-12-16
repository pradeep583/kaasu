import type { Tokens } from "./types";

/** WCAG 2.x contrast math for the opaque hex tokens a theme must keep readable. */
function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a 6-digit hex color: ${hex}`);
  const n = parseInt(m[1]!, 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export interface ContrastCheck { name: string; fg: string; bg: string; min: number }

/** The text/background pairs the UI actually draws. Body text needs 4.5:1. */
export function contrastChecks(t: Tokens): ContrastCheck[] {
  const pairs: [string, keyof Tokens, keyof Tokens][] = [
    ["Text on page", "ink", "paper"],
    ["Text on card", "ink", "sheet"],
    ["Secondary text on page", "ink-2", "paper"],
    ["Secondary text on card", "ink-2", "sheet"],
    ["Link / accent on card", "bank", "sheet"],
    ["Link / accent on page", "bank", "paper"],
    ["Text on primary button", "on-bank", "bank"],
    ["Error text on card", "stamp", "sheet"],
    ["Positive amount on card", "credit", "sheet"],
    ["Warning banner text", "amber", "amber-bg"],
  ];
  return pairs.map(([name, fg, bg]) => ({ name, fg: t[fg] as string, bg: t[bg] as string, min: 4.5 }));
}
