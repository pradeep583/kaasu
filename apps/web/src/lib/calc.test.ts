import { describe, expect, it } from "vitest";
import { calculate, isSum, pressKey } from "./calc";

const type = (keys: string) => [...keys].reduce(pressKey, "");

describe("calculate", () => {
  it("reads a plain amount", () => {
    expect(calculate("250")).toBe(25000);
    expect(calculate("₹1,499.50")).toBe(149950);
  });

  it("adds up, multiplying and dividing first", () => {
    expect(calculate("120+45×2")).toBe(21000);
    expect(calculate("500−120.50")).toBe(37950);
    expect(calculate("100÷3")).toBe(3333);
    expect(calculate("0.1+0.2")).toBe(30);
  });

  it("ignores an unfinished end", () => {
    expect(calculate("120+")).toBe(12000);
    expect(calculate("12.")).toBe(1200);
  });

  it("refuses what isn't a positive amount", () => {
    for (const bad of ["", "0", "abc", "5−9", "5÷0", "1.234", "+5"]) expect(calculate(bad)).toBeNull();
  });
});

describe("pressKey", () => {
  it("builds a sum", () => {
    expect(type("120+45")).toBe("120+45");
    expect(isSum("120+45")).toBe(true);
    expect(isSum("120")).toBe(false);
  });

  it("swaps one operator for another and won't start with one", () => {
    expect(type("+5")).toBe("5");
    expect(type("5+×2")).toBe("5×2");
  });

  it("allows one decimal point and two paise digits", () => {
    expect(type(".5")).toBe("0.5");
    expect(type("1.2.345")).toBe("1.23");
    expect(type("007")).toBe("7");
  });

  it("clears everything with C", () => {
    expect(pressKey("120+45", "C")).toBe("");
  });

  it("replaces a sum with its total on =", () => {
    expect(pressKey("120+45", "=")).toBe("165");
    expect(pressKey("100÷3", "=")).toBe("33.33");
    expect(pressKey("5−9", "=")).toBe("5−9");
  });

  it("types two zeros with 00, but not at the start", () => {
    expect(pressKey("5", "00")).toBe("500");
    expect(pressKey("", "00")).toBe("");
    expect(pressKey("5+", "00")).toBe("5+");
  });

  it("deletes the last character", () => {
    expect(type("45⌫")).toBe("4");
  });
});
