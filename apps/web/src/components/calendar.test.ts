import { describe, expect, it } from "vitest";
import { monthGrid } from "./calendar";

describe("monthGrid", () => {
  it("starts on Monday and ends on the last day", () => {
    const g = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(g[0]).toBeNull();
    expect(g[1]).toBe("2026-12-01");
    expect(g.at(-1)).toBe("2026-12-31");
  });
  it("handles leap February", () => {
    expect(monthGrid(2028, 1).at(-1)).toBe("2028-02-29");
  });
});
