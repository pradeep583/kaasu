import { describe, expect, it } from "vitest";
import { contrastChecks, contrast } from "./contrast";
import { buildThemeCss, resolveTokens } from "./css";
import { availableModes, getTheme, resolveMode, THEMES } from "./registry";
import { CORE_KEYS, STYLE_KEYS } from "./types";

describe("theme registry", () => {
  it("ships three themes in order", () => {
    expect(THEMES.map((t) => t.id)).toEqual(["kaasu", "glass", "amoled"]);
  });

  it("has unique ids", () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });

  it("falls back to kaasu for an unknown id", () => {
    expect(getTheme("nope").id).toBe("kaasu");
  });
});

describe("mode resolution", () => {
  const glass = getTheme("glass");
  const amoled = getTheme("amoled");

  it("follows the system when a theme ships both modes", () => {
    expect(resolveMode(glass, "auto", true)).toBe("dark");
    expect(resolveMode(glass, "auto", false)).toBe("light");
  });
  it("honours an explicit choice", () => {
    expect(resolveMode(glass, "light", true)).toBe("light");
  });
  it("ignores the system and the choice for single-mode themes", () => {
    expect(resolveMode(amoled, "auto", false)).toBe("dark");
    expect(resolveMode(amoled, "light", false)).toBe("dark");
  });
  it("reports available modes", () => {
    expect(availableModes(glass)).toEqual(["light", "dark"]);
    expect(availableModes(amoled)).toEqual(["dark"]);
  });
});

describe("token completeness", () => {
  for (const theme of THEMES) {
    for (const [mode, tokens] of Object.entries(theme.modes)) {
      it(`${theme.id}/${mode} defines every core token and resolves every style token`, () => {
        for (const k of CORE_KEYS) expect(tokens![k], `missing core token ${k}`).toBeTruthy();
        const resolved = resolveTokens(tokens!);
        for (const k of STYLE_KEYS) expect(resolved[k], `missing style token ${k}`).toBeTruthy();
      });
    }
  }
});

describe("accessibility: text contrast per theme and mode", () => {
  for (const theme of THEMES) {
    for (const [mode, tokens] of Object.entries(theme.modes)) {
      for (const check of contrastChecks(tokens!)) {
        it(`${theme.id}/${mode}: ${check.name} is at least ${check.min}:1`, () => {
          expect(contrast(check.fg, check.bg)).toBeGreaterThanOrEqual(check.min);
        });
      }
    }
  }
});

describe("generated CSS", () => {
  const css = buildThemeCss(THEMES, "glass");
  it("scopes each theme and mode by attribute", () => {
    expect(css).toContain('[data-theme="amoled"][data-mode="dark"]{');
    expect(css).toContain('[data-theme="kaasu"][data-mode="light"]{');
    expect(css).not.toContain('[data-theme="amoled"][data-mode="light"]');
  });
  it("styles the page before a theme is chosen", () => {
    expect(css).toContain(':root:not([data-theme]),[data-theme="glass"][data-mode="light"]{');
  });
  it("sets color-scheme so native controls match", () => {
    expect(css).toContain("color-scheme:dark");
    expect(css).toContain("color-scheme:light");
  });
});
