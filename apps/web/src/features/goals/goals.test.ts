import { describe, expect, it } from "vitest";
import type { GoalView } from "@fin/shared";
import { goalAdvice } from "./labels";

const goal = (over: Partial<GoalView>): GoalView => ({
  id: "g", kind: "SAVINGS", name: "Goa", icon: "plane", targetPaise: 100, savedPaise: 0, deadline: null, coverMonths: null, pct: 0,
  remainingPaise: 100, suggestedMonthlyPaise: 500_000, pacePaise: null, projectedDate: null, status: "open", ...over,
});

describe("goal advice", () => {
  it("suggests a monthly amount before there's any history", () => {
    expect(goalAdvice(goal({}))).toBe("₹5,000 a month gets you there in a year.");
    expect(goalAdvice(goal({ deadline: "2027-06-01" }))).toContain("to make 1 Jun 2027");
  });
  it("shows the projection, and what to change only when behind", () => {
    const paced = { deadline: "2027-06-01", pacePaise: 100_000, projectedDate: "2027-05-01" };
    expect(goalAdvice(goal({ ...paced, status: "on-track" }))).not.toContain("Put aside");
    expect(goalAdvice(goal({ ...paced, status: "behind" }))).toContain("Put aside ₹5,000");
  });
  it("covers reached and overdue", () => {
    expect(goalAdvice(goal({ status: "reached" }))).toContain("Reached");
    expect(goalAdvice(goal({ status: "overdue", deadline: "2026-01-01" }))).toContain("Pick a new date");
  });
});
