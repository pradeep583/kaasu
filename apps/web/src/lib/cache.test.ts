import { describe, expect, it, vi } from "vitest";
import { createCache } from "./cache";

const make = () => {
  let n = 0;
  const fetcher = vi.fn(async (_path: string) => ++n);
  return { fetcher, cache: createCache(fetcher, () => false) };
};

describe("read cache", () => {
  it("remembers the last answer", async () => {
    const { cache } = make();
    expect(cache.peek("/accounts")).toBeNull();
    await cache.read("/accounts");
    expect(cache.peek("/accounts")).toBe(1);
  });

  it("shares one request between two askers", async () => {
    const { cache, fetcher } = make();
    await Promise.all([cache.read("/accounts"), cache.read("/accounts")]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("forgets everything after a change", async () => {
    const { cache } = make();
    await cache.read("/accounts");
    cache.changed();
    expect(cache.peek("/accounts")).toBeNull();
  });

  it("does not keep an answer that was being read while something changed", async () => {
    const { cache } = make();
    const reading = cache.read("/accounts");
    cache.changed();
    await reading;
    expect(cache.peek("/accounts")).toBeNull();
  });

  it("shows yesterday's answer while today's loads", async () => {
    const { cache } = make();
    await cache.read("/subscriptions/overview?today=2026-12-09");
    expect(cache.peek("/subscriptions/overview?today=2026-12-10")).toBe(1);
  });
});
