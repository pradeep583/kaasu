import { describe, expect, it } from "vitest";
import { localToday, paiseToField, parseRupees } from "../../lib/format";
import { dateParts, dueLabel } from "./due";
import { searchServices } from "./LogoPicker";
import { initials } from "./ServiceLogo";

describe("parseRupees", () => {
  it("reads whole and decimal rupees into paise", () => {
    expect(parseRupees("499")).toBe(49900);
    expect(parseRupees("1,499.50")).toBe(149950);
    expect(parseRupees("₹ 99")).toBe(9900);
    expect(parseRupees("0.5")).toBe(50);
  });
  it("rejects zero, negatives, junk and too many decimals", () => {
    for (const bad of ["", "0", "-5", "abc", "12.345", "1e3", "4.99.1"]) expect(parseRupees(bad), bad).toBeNull();
  });
  it("round-trips with paiseToField", () => {
    expect(paiseToField(49950)).toBe("499.50");
    expect(paiseToField(50000)).toBe("500");
    expect(parseRupees(paiseToField(149950))).toBe(149950);
  });
  it("floating point does not lose a paisa", () => expect(parseRupees("19.99")).toBe(1999));
});

describe("localToday", () => {
  it("uses the local calendar date", () => expect(localToday(new Date(2026, 11, 9, 0, 30))).toBe("2026-12-09"));
});

describe("dueLabel", () => {
  it("words each range", () => {
    expect(dueLabel(0).text).toBe("Due today");
    expect(dueLabel(1).text).toBe("Due tomorrow");
    expect(dueLabel(5).text).toBe("Due in 5 days");
    expect(dueLabel(10).text).toBe("In 10 days");
    expect(dueLabel(21).text).toBe("In 3 weeks");
    expect(dueLabel(90).text).toBe("In 3 months");
    expect(dueLabel(-1).text).toBe("Was due yesterday");
    expect(dueLabel(-4).text).toBe("Was due 4 days ago");
  });
  it("marks urgency", () => {
    expect(dueLabel(0).tone).toBe("soon");
    expect(dueLabel(3).tone).toBe("soon");
    expect(dueLabel(6).tone).toBe("later");
    expect(dueLabel(-2).tone).toBe("overdue");
  });
  it("splits a date without timezone drift", () => expect(dateParts("2027-01-03")).toEqual({ day: "3", month: "Jan" }));
});

describe("logo picker search", () => {
  it("lists everything for an empty query", () => expect(searchServices("").length).toBeGreaterThan(25));
  it("finds by name, key and alias, ignoring case", () => {
    expect(searchServices("NETFLIX").map((s) => s.key)).toEqual(["netflix"]);
    expect(searchServices("disney").map((s) => s.key)).toContain("hotstar");
    expect(searchServices("ps plus").map((s) => s.key)).toEqual(["playstation"]);
  });
  it("returns nothing for an unknown service", () => expect(searchServices("zzzz")).toEqual([]));
  it("includes the services named in the brief", () => {
    for (const k of ["netflix", "spotify", "primevideo", "hotstar", "youtube", "jio", "airtel", "zomato", "swiggy", "chatgpt", "icloud", "notion"]) {
      expect(searchServices(k).some((s) => s.key === k), k).toBe(true);
    }
  });
});

describe("initials", () => {
  it("takes up to two letters", () => {
    expect(initials("Netflix")).toBe("N");
    expect(initials("my gym club")).toBe("MG");
    expect(initials("   ")).toBe("?");
  });
});
