/**
 * Theme token contract.
 *
 * A theme is one file in ./definitions that default-exports `defineTheme({...})`.
 * Every UI rule reads these tokens as CSS variables (`--paper`, `--shadow`, ...), so adding a theme
 * never touches component CSS: drop a file in ./definitions and it appears in Settings.
 *
 * - CORE tokens (palette + type) are required, because contrast depends on them.
 * - STYLE tokens (material, shape, depth, motion) are optional and fall back to the flat defaults.
 */

export const CORE_KEYS = [
  "paper", "sheet", "ink", "ink-2", "rule", "rule-soft",
  "bank", "bank-2", "on-bank", "stamp", "credit", "amber", "amber-bg",
  "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8",
] as const;
export type CoreKey = (typeof CORE_KEYS)[number];

export const STYLE_KEYS = [
  // material: translucent layers and what sits behind them
  "glass", "glass-thick", "glass-edge", "glass-line", "sheen", "blur", "backdrop",
  // shape
  "r-sm", "r-md", "r-lg", "r-btn",
  // depth
  "shadow", "shadow-hover", "btn-shadow", "btn-shadow-hover", "btn-shadow-active",
  "primary-bg", "primary-shadow", "primary-shadow-hover", "danger-bg", "field-shadow", "focus-ring", "mark-filter",
  // motion on controls
  "btn-hover-transform", "btn-press-transform", "ease",
  // bars and hero
  "bar-ok", "bar-warn", "bar-over", "hero-bg", "on-hero",
  // type
  "font-display", "weight-display", "weight-body", "tracking-display",
] as const;
export type StyleKey = (typeof STYLE_KEYS)[number];

export type Tokens = Record<CoreKey, string> & Partial<Record<StyleKey, string>>;
export type Mode = "light" | "dark";

export interface ThemeDef {
  id: string;
  label: string;
  /** One line shown under the preview card. */
  blurb: string;
  /** Sort position in the picker. */
  order: number;
  /** A theme may ship a light mode, a dark mode, or both. With both, it follows the system by default. */
  modes: Partial<Record<Mode, Tokens>>;
}

export function defineTheme(def: ThemeDef): ThemeDef {
  return def;
}

/** Build a dark variant from a light one (or the reverse) without repeating shared tokens. */
export function derive(base: Tokens, overrides: Partial<Tokens>): Tokens {
  return { ...base, ...overrides };
}
