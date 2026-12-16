import { motionOn } from "../lib/motion";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { buildThemeCss, resolveTokens } from "./css";
import { setSystemBars } from "../lib/native";
import { CUSTOM_VAR_NAMES, customVars, readCustom, writeCustom, type Custom } from "./custom";
import { availableModes, DEFAULT_THEME_ID, getTheme, resolveMode, THEMES, type ModePref } from "./registry";
import type { Mode, ThemeDef } from "./types";

const KEY = "ledgerly.theme";
const RESOLVED_KEY = "ledgerly.theme.resolved"; // read by the inline script in index.html before first paint

interface Pref { theme: string; mode: ModePref }
const DEFAULT_PREF: Pref = { theme: DEFAULT_THEME_ID, mode: "auto" };

function readPref(): Pref {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Pref> | null;
    // The old default look is replaced once. Choosing Glass again in Settings sticks.
    const moved = localStorage.getItem("kaasu.look");
    localStorage.setItem("kaasu.look", "1");
    if (!raw) return DEFAULT_PREF;
    if (!moved && raw.theme === "glass") {
      const next: Pref = { theme: DEFAULT_THEME_ID, mode: raw.mode ?? "auto" };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    }
    const mode: ModePref = raw.mode === "light" || raw.mode === "dark" ? raw.mode : "auto";
    return { theme: getTheme(String(raw.theme)).id, mode };
  } catch {
    return DEFAULT_PREF;
  }
}

// Token CSS goes in once, at module load, so the first React paint is already themed.
function installThemeCss() {
  let el = document.getElementById("theme-tokens");
  if (!el) {
    el = document.createElement("style");
    el.id = "theme-tokens";
    document.head.appendChild(el);
  }
  el.textContent = buildThemeCss(THEMES, DEFAULT_THEME_ID);
}
installThemeCss();

const systemDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

function paint(theme: ThemeDef, mode: Mode) {
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.mode = mode;
  setSystemBars(mode);
  const paper = resolveTokens(theme.modes[mode]!).paper!;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper);
  try {
    localStorage.setItem(RESOLVED_KEY, JSON.stringify({ theme: theme.id, mode, paper }));
  } catch {
    /* private mode: the choice just will not survive a reload */
  }
}

/** Cross-fade the whole page when the browser can; otherwise fade colors with a short-lived class. No layout is touched either way. */
function swap(apply: () => void, animate: boolean) {
  if (!animate || !motionOn()) return apply();
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (doc.startViewTransition) {
    doc.startViewTransition(apply);
    return;
  }
  const root = document.documentElement;
  root.classList.add("theme-xfade");
  apply();
  window.setTimeout(() => root.classList.remove("theme-xfade"), 400);
}

interface ThemeContextValue {
  theme: ThemeDef;
  themes: ThemeDef[];
  mode: Mode;
  modePref: ModePref;
  modes: Mode[];
  setTheme: (id: string) => void;
  setModePref: (mode: ModePref) => void;
  /** The person's own changes to the current theme. */
  custom: Custom;
  setCustom: (next: Custom) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPref] = useState<Pref>(readPref);
  const [systemDark, setSystemDark] = useState(systemDarkQuery.matches);

  const theme = getTheme(pref.theme);
  const mode = resolveMode(theme, pref.mode, systemDark);

  useEffect(() => {
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    systemDarkQuery.addEventListener("change", on);
    return () => systemDarkQuery.removeEventListener("change", on);
  }, []);

  // Keep other tabs in step.
  useEffect(() => {
    const on = (e: StorageEvent) => e.key === KEY && setPref(readPref());
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  const [allCustom, setAllCustom] = useState(readCustom);
  const custom = useMemo<Custom>(() => allCustom[theme.id] ?? {}, [allCustom, theme.id]);

  // Personal changes are set on <html> itself, so they win over the theme's stylesheet. Previews are unaffected.
  useEffect(() => {
    const style = document.documentElement.style;
    CUSTOM_VAR_NAMES.forEach((name) => style.removeProperty(`--${name}`));
    Object.entries(customVars(custom, theme.modes[mode]!, mode)).forEach(([name, v]) => style.setProperty(`--${name}`, v));
  }, [custom, theme, mode]);

  const setCustom = useCallback(
    (next: Custom) =>
      setAllCustom((prev) => {
        const all = { ...prev, [theme.id]: next };
        writeCustom(all);
        return all;
      }),
    [theme.id],
  );

  // First paint applies instantly; later changes cross-fade.
  const [first, setFirst] = useState(true);
  useEffect(() => {
    swap(() => paint(theme, mode), !first);
    setFirst(false);
    document.getElementById("theme-boot")?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.id, mode]);

  const save = useCallback((next: Pref) => {
    setPref(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* see paint() */
    }
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      themes: THEMES,
      mode,
      modePref: pref.mode,
      modes: availableModes(theme),
      setTheme: (id) => save({ ...pref, theme: id }),
      setModePref: (m) => save({ ...pref, mode: m }),
      custom,
      setCustom,
    }),
    [theme, mode, pref, save, custom, setCustom],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}
