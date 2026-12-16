import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function fakeDevice(reduceMotion: boolean) {
  const store = new Map<string, string>();
  const dataset: Record<string, string> = {};
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduceMotion, addEventListener: () => {} }) });
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal("document", { documentElement: { dataset } });
  return { dataset };
}

describe("motion switch", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("is off by default when the device asks for reduced motion", async () => {
    const { dataset } = fakeDevice(true);
    const m = await import("./motion");
    m.startMotion();
    expect(m.motionOn()).toBe(false);
    expect(dataset.motion).toBe("off");
  });

  it("is on by default otherwise", async () => {
    const { dataset } = fakeDevice(false);
    const m = await import("./motion");
    m.startMotion();
    expect(dataset.motion).toBe("on");
  });

  it("keeps your choice, even against the device setting", async () => {
    const { dataset } = fakeDevice(true);
    const m = await import("./motion");
    m.setMotion(true);
    expect(m.motionOn()).toBe(true);
    expect(dataset.motion).toBe("on");
    m.setMotion(false);
    expect(dataset.motion).toBe("off");
  });
});
