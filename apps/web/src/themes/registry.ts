import type { Mode, ThemeDef } from "./types";

// Every file in ./definitions is a theme. Adding one needs no registration anywhere else.
const found = import.meta.glob<{ default: ThemeDef }>("./definitions/*.ts", { eager: true });

export const THEMES: ThemeDef[] = Object.values(found)
  .map((m) => m.default)
  .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));

export const DEFAULT_THEME_ID = "kaasu";

export function getTheme(id: string): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME_ID) ?? THEMES[0]!;
}

export function availableModes(theme: ThemeDef): Mode[] {
  return (["light", "dark"] as const).filter((m) => theme.modes[m]);
}

export type ModePref = "auto" | Mode;

/** auto follows the system, but only between modes the theme actually ships. */
export function resolveMode(theme: ThemeDef, pref: ModePref, systemDark: boolean): Mode {
  const modes = availableModes(theme);
  if (pref !== "auto" && modes.includes(pref)) return pref;
  if (modes.length === 1) return modes[0]!;
  return systemDark ? "dark" : "light";
}
