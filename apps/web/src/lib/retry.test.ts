import { describe, expect, it, vi } from "vitest";
import { fetchWithRetry } from "./retry";

const res = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers });
const sleep = vi.fn(async () => {});

describe("request retry", () => {
  it("retries a read after a network error and then succeeds", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValue(res(200));
    expect((await fetchWithRetry("/x", {}, { fetcher, sleep })).status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("gives up after two retries with a readable message", async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError("offline"));
    await expect(fetchWithRetry("/x", {}, { fetcher, sleep })).rejects.toThrow("Can't reach the server");
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("never repeats a save", async () => {
    for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
      const fetcher = vi.fn().mockResolvedValue(res(503));
      await fetchWithRetry("/x", { method }, { fetcher, sleep });
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });
  it("does not retry real errors", async () => {
    for (const status of [400, 401, 404, 500]) {
      const fetcher = vi.fn().mockResolvedValue(res(status));
      await fetchWithRetry("/x", {}, { fetcher, sleep });
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });
  it("waits as long as the server asks, but not for minutes", async () => {
    const wait = vi.fn(async () => {});
    const soon = vi.fn().mockResolvedValueOnce(res(429, { "retry-after": "2" })).mockResolvedValue(res(200));
    await fetchWithRetry("/x", {}, { fetcher: soon, sleep: wait });
    expect(wait).toHaveBeenCalledWith(2000);

    const late = vi.fn().mockResolvedValue(res(429, { "retry-after": "600" }));
    expect((await fetchWithRetry("/x", {}, { fetcher: late, sleep: wait })).status).toBe(429);
    expect(late).toHaveBeenCalledTimes(1);
  });
});
