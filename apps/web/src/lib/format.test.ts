import { describe, expect, it } from "vitest";
import { formatDate } from "./format";

describe("dates", () => {
  it("leaves the year off this year, and shows it otherwise", () => {
    expect(formatDate("2026-12-15", "2026-12-11")).toBe("15 Dec");
    expect(formatDate("2025-01-03", "2026-12-11")).toBe("3 Jan 2025");
  });
});
