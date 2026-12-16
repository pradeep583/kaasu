import { describe, expect, it } from "vitest";
import { createElement as h, Fragment, isValidElement } from "react";
import { flattenOptions, nextMatch } from "./select-options";

describe("dropdown options", () => {
  it("reads plain, mapped and mixed-text options", () => {
    const nodes = [
      h("option", { value: "" }, "Any"),
      [h("option", { key: "a", value: 7 }, 7, " days"), h("option", { key: "b", value: "x", disabled: true }, "Off")],
      false,
      h(Fragment, null, h("option", null, "Bare")),
    ];
    expect(flattenOptions(nodes, isValidElement)).toEqual([
      { value: "", text: "Any", disabled: false },
      { value: "7", text: "7 days", disabled: false },
      { value: "x", text: "Off", disabled: true },
      { value: "Bare", text: "Bare", disabled: false },
    ]);
  });
  it("finds by typing, cycling on a repeated letter", () => {
    const labels = ["Food", "Fuel", "Gym", "Fun"];
    expect(nextMatch(labels, "f", 0)).toBe(1);
    expect(nextMatch(labels, "f", 3)).toBe(0);
    expect(nextMatch(labels, "gy", 0)).toBe(2);
    expect(nextMatch(labels, "z", 0)).toBe(-1);
  });
});
