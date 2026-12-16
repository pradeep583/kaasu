import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasCelebrated, markCelebrated } from "./celebrated";

describe("goal celebration memory", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("celebrates each goal once", () => {
    expect(hasCelebrated("a")).toBe(false);
    markCelebrated("a");
    markCelebrated("a");
    expect(hasCelebrated("a")).toBe(true);
    expect(hasCelebrated("b")).toBe(false);
  });
});
