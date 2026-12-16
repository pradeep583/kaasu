import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";
import { customVars, CUSTOM_VAR_NAMES } from "./custom";
import glass from "./definitions/glass";

const PICKS = ["#ffff00", "#ffffff", "#000000", "#ff0000", "#00ff99", "#7a3fb0", "#f2a600"];

describe("custom theme colors", () => {
  for (const mode of ["light", "dark"] as const) {
    const tokens = glass.modes[mode]!;
    it(`keeps any accent readable in ${mode} mode`, () => {
      for (const accent of PICKS) {
        const v = customVars({ accent }, tokens, mode);
        expect(contrast(v.bank!, tokens.sheet), `${accent} on card`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v.bank!, tokens.paper), `${accent} on page`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v["on-bank"]!, v.bank!), `${accent} button text`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
  it("changes nothing when nothing is set, and ignores junk", () => {
    expect(customVars({}, glass.modes.light!, "light")).toEqual({});
    expect(customVars({ accent: "red; }", glow: "url(x)" }, glass.modes.light!, "light")).toEqual({});
  });
  it("turns blur off at zero and keeps sizes in range", () => {
    expect(customVars({ blur: 0 }, glass.modes.light!, "light").blur).toBe("none");
    expect(customVars({ blur: 999, radius: 999 }, glass.modes.light!, "light")).toMatchObject({ blur: "blur(40px) saturate(180%)", "r-md": "32px" });
  });
  it("lists every variable it can set, so reset clears them all", () => {
    const all = customVars({ accent: "#ff0000", glow: "#00ff00", blur: 5, radius: 10 }, glass.modes.light!, "light");
    expect(Object.keys(all).filter((k) => !CUSTOM_VAR_NAMES.includes(k))).toEqual([]);
  });
});
