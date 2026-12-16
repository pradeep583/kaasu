import { STYLE_DEFAULTS } from "./defaults";
import type { Mode, ThemeDef, Tokens } from "./types";

/** A mode's tokens with defaults filled in. */
export function resolveTokens(tokens: Tokens): Record<string, string> {
  return { ...STYLE_DEFAULTS, ...tokens } as Record<string, string>;
}

function block(selector: string, mode: Mode, tokens: Tokens): string {
  const decls = Object.entries(resolveTokens(tokens))
    .map(([k, v]) => `--${k}:${v}`)
    .join(";");
  return `${selector}{${decls};color-scheme:${mode}}`;
}

/**
 * One scoped rule per theme and mode: `[data-theme="id"][data-mode="light"]{--paper:...}`.
 * Scoping by attribute (not by :root) lets any element, such as a preview card in Settings,
 * wear a theme without touching the page.
 */
export function buildThemeCss(themes: ThemeDef[], fallbackId: string): string {
  const out: string[] = [];
  for (const t of themes) {
    for (const mode of ["light", "dark"] as const) {
      const tokens = t.modes[mode];
      if (!tokens) continue;
      const scope = `[data-theme="${t.id}"][data-mode="${mode}"]`;
      // The fallback theme's light mode also answers to a bare :root, so the page is styled even before JS picks a theme.
      const selector = t.id === fallbackId && mode === "light" ? `:root:not([data-theme]),${scope}` : scope;
      out.push(block(selector, mode, tokens));
    }
  }
  return out.join("\n");
}
