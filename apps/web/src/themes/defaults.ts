import type { StyleKey } from "./types";

/**
 * Style tokens a theme does not set fall back to this flat, Material-like look.
 * Values may reference core tokens (`var(--sheet)`), so a flat theme gets solid surfaces for free.
 */
export const STYLE_DEFAULTS: Record<StyleKey, string> = {
  glass: "var(--sheet)",
  "glass-thick": "var(--sheet)",
  "glass-edge": "transparent",
  "glass-line": "var(--rule)",
  sheen: "transparent",
  blur: "none",
  backdrop: "none",

  "r-sm": "8px",
  "r-md": "12px",
  "r-lg": "16px",
  "r-btn": "8px",

  shadow: "0 1px 2px rgba(0, 0, 0, 0.06), 0 1px 3px rgba(0, 0, 0, 0.08)",
  "shadow-hover": "0 2px 4px rgba(0, 0, 0, 0.08), 0 8px 20px -6px rgba(0, 0, 0, 0.18)",
  "btn-shadow": "none",
  "btn-shadow-hover": "0 2px 8px -2px rgba(0, 0, 0, 0.25)",
  "btn-shadow-active": "none",
  "primary-bg": "var(--bank)",
  "primary-shadow": "none",
  "primary-shadow-hover": "0 4px 12px -3px color-mix(in srgb, var(--bank) 60%, transparent)",
  "danger-bg": "var(--stamp)",
  "field-shadow": "none",
  "focus-ring": "0 0 0 3px color-mix(in srgb, var(--bank) 28%, transparent)",
  "mark-filter": "none",

  "btn-hover-transform": "translateY(-1px)",
  "btn-press-transform": "scale(0.97)",
  ease: "cubic-bezier(0.16, 1, 0.3, 1)",

  "bar-ok": "var(--bank)",
  "bar-warn": "var(--amber)",
  "bar-over": "var(--stamp)",
  "hero-bg": "var(--bank)",
  "on-hero": "var(--on-bank)",

  "font-display": '"Bricolage Grotesque", "Segoe UI", system-ui, sans-serif',
  "weight-display": "700",
  "weight-body": "400",
  "tracking-display": "-0.02em",
};
