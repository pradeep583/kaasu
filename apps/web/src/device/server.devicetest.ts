// Runs the real API routes against the in-app database, the way the phone app does.
import { createHash as nodeHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { handle } from "./server";
import { sha256Hex } from "./node-crypto";

async function call(method: string, path: string, body?: unknown, expected?: number): Promise<any> {
  const res = await handle(`/api${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json();
  if (expected) expect(res.status, `${method} ${path} ${JSON.stringify(data)}`).toBe(expected);
  else expect(res.status, `${method} ${path} ${JSON.stringify(data)}`).toBeLessThan(300);
  return data;
}

const today = "2026-12-10";
const month = "2026-12";

describe("in-app server", () => {
  it("hashes exactly like Node", async () => {
    // node:crypto is aliased to our version in this build, so compare against the Web Crypto implementation.
    for (const text of ["", "abc", "a".repeat(55), "b".repeat(64), "₹ UPI/zomato|2026-12-10|-48650|1".repeat(7)]) {
      const real = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      expect(sha256Hex(text)).toBe([...new Uint8Array(real)].map((b) => b.toString(16).padStart(2, "0")).join(""));
    }
    expect(nodeHash).toBeTypeOf("function");
  });

  it("covers every screen's requests", async () => {
    await call("GET", "/auth/me", undefined, 401);
    await call("POST", "/auth/register", { email: "phone@example.com", password: "test-password-1" });
    expect((await call("GET", "/auth/me")).email).toBe("phone@example.com");
    await call("POST", "/auth/logout");
    await call("GET", "/accounts", undefined, 401);
    await call("POST", "/auth/login", { email: "phone@example.com", password: "wrong-password" }, 401);
    await call("POST", "/auth/login", { email: "phone@example.com", password: "test-password-1" });

    const categories = await call("GET", "/categories");
    expect(categories.length).toBeGreaterThan(20);
    const food = categories.find((c: any) => c.name === "Food & Dining");
    const account = await call("POST", "/accounts", { name: "Savings", type: "BANK", openingBalancePaise: 100000 });

    // Transactions
    const made = await call("POST", "/transactions", { accountId: account.id, type: "DEBIT", amountPaise: 25000, description: "Tea stall", date: today, tags: ["work"] });
    await call("PATCH", `/transactions/${made.id ?? made.transaction?.id}`, { categoryId: food.id });
    const list = await call("GET", `/transactions?month=${month}`);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ amountPaise: -25000, date: today, categoryId: food.id, tags: ["work"] });
    expect(await call("GET", "/transactions?search=tea")).toHaveLength(1);

    // CSV import, twice: the second time everything is a duplicate
    const file = { accountId: account.id, csv: "Date,Narration,Amount\n01/12/2026,UPI/SWIGGY ORDER,-450.00\n02/12/2026,SALARY,50000.00\n", mapping: { date: "Date", description: "Narration", amount: "Amount", dateFormat: "DD/MM/YYYY" } };
    expect((await call("POST", "/imports/preview", file)).total).toBe(2);
    await call("POST", "/imports/commit", { ...file, bankName: "Test bank" });
    expect((await call("POST", "/imports/preview", file)).duplicates).toBe(2);
    expect(await call("GET", "/mapping-templates")).toHaveLength(1);

    // Budgets
    await call("PUT", "/budgets", { categoryId: food.id, month, limitPaise: 500000 });
    await call("GET", `/budgets?month=${month}`);
    await call("GET", `/budgets/suggest?month=${month}`);
    await call("PUT", "/overall-budget", { limitPaise: 2500000 });
    await call("GET", "/overall-budget");

    // Analytics
    const summary = await call("GET", `/analytics/summary?month=${month}&today=${today}`);
    expect(summary.incomePaise).toBe(5000000);
    expect(summary.expensePaise).toBe(70000);
    await call("GET", `/analytics/insights?today=${today}`);
    await call("GET", "/net-worth");

    // Subscriptions
    const sub = await call("POST", "/subscriptions", { name: "Netflix", amountPaise: 19900, cadence: "MONTHLY", nextDate: "2026-12-15", reminderDays: 3 });
    await call("PATCH", `/subscriptions/${sub.id}`, { amountPaise: 24900 });
    await call("GET", "/subscriptions");

    // Goals, challenges, IOUs
    const goal = await call("POST", "/goals", { name: "Trip", targetPaise: 2000000 });
    await call("POST", `/goals/${goal.id}/contribute`, { amountPaise: 100000, date: today });
    await call("GET", `/goals?today=${today}`);
    await call("POST", "/challenges", { days: 7, startDate: today });
    await call("GET", `/challenges?today=${today}`);
    await call("POST", "/ious/split", { description: "Dinner", totalPaise: 90000, friends: ["Asha", "Ravi"], paidBy: "me" });
    expect((await call("GET", "/ious")).owedToMePaise).toBe(60000);
    await call("POST", "/ious/settle-person", { counterparty: "Asha" });

    // Investments and rules
    await call("POST", "/holdings", { name: "Index fund", assetClass: "MUTUAL_FUND", investedPaise: 100000, currentValuePaise: 120000 });
    await call("GET", "/holdings");
    await call("POST", "/rules", { match: "swiggy", categoryId: food.id });
    await call("GET", "/rules");
    await call("GET", "/recurring");

    // Backup, restore, and nothing lost
    const backup = await call("GET", "/backup");
    expect(backup.transactions).toHaveLength(3);
    await call("POST", "/backup/restore", { confirm: "REPLACE", backup });
    const again = await call("GET", "/backup");
    for (const key of ["accounts", "categories", "transactions", "goals", "ious", "subscriptions", "holdings", "rules", "budgets"]) {
      expect(again[key].length, key).toBe(backup[key].length);
    }

    // A broken file changes nothing
    const broken = { ...backup, transactions: [...backup.transactions, backup.transactions[0]] };
    await call("POST", "/backup/restore", { confirm: "REPLACE", backup: broken }, 400);
    expect((await call("GET", "/backup")).transactions).toHaveLength(3);

    await call("GET", "/nothing-here", undefined, 404);
    await call("DELETE", "/auth/me");
    await call("GET", "/accounts", undefined, 401);
  }, 60_000);

  it("keeps category budgets within the overall one, and can delete everything", async () => {
    await call("POST", "/auth/register", { email: "rules@example.com", password: "test-password-1" });
    const [a, b] = (await call("GET", "/categories")).filter((c: any) => !c.isIncome);
    await call("PUT", "/overall-budget", { limitPaise: 1000000 });
    await call("PUT", "/budgets", { categoryId: a.id, month: "2099-01", limitPaise: 700000 });
    expect((await call("PUT", "/budgets", { categoryId: b.id, month: "2099-01", limitPaise: 400000 }, 400)).error).toContain("3,000");
    await call("PUT", "/budgets", { categoryId: b.id, month: "2099-01", limitPaise: 300000 });
    expect((await call("PUT", "/overall-budget", { limitPaise: 900000 }, 400)).error).toContain("10,000");
    await call("DELETE", `/budgets/${b.id}?month=2099-01`);
    await call("PUT", "/overall-budget", { limitPaise: 900000 });
    await call("PUT", "/overall-budget", { limitPaise: null });

    const account = await call("POST", "/accounts", { name: "Cash", type: "CASH", openingBalancePaise: 0 });
    await call("POST", "/transactions", { accountId: account.id, type: "DEBIT", amountPaise: 100, description: "Tea", date: today });
    await call("POST", "/goals", { name: "Trip", targetPaise: 2000000 });
    for (const cadence of ["DAILY", "HALF_YEARLY"]) await call("POST", "/subscriptions", { name: cadence, amountPaise: 100, cadence, nextDate: "2026-01-31" });
    expect((await call("GET", `/subscriptions/overview?today=${today}`)).items.map((i: any) => i.nextDate).sort()).toEqual(["2026-12-10", "2027-01-31"]);
    await call("DELETE", "/auth/data", { confirm: "no" }, 400);
    await call("DELETE", "/auth/data", { confirm: "DELETE" });

    expect((await call("GET", "/auth/me")).email).toBe("rules@example.com");
    const left = await call("GET", "/backup");
    for (const key of ["accounts", "transactions", "goals", "budgets", "subscriptions", "holdings", "ious", "rules"]) expect(left[key], key).toHaveLength(0);
    expect(left.categories.length).toBeGreaterThan(20);
  }, 60_000);

  it("keeps loans, goals, subscriptions and tags in step with Transactions", async () => {
    await call("POST", "/auth/register", { email: "links@example.com", password: "test-password-9" });
    const account = await call("POST", "/accounts", { name: "Bank", type: "BANK", openingBalancePaise: 10_000_000 });
    const all = async (): Promise<any[]> => call("GET", "/transactions");
    const spent = async () => (await call("GET", `/analytics/summary?month=${month}&today=${today}`)).expensePaise;
    const balance = async () => (await call("GET", `/analytics/summary?month=${month}&today=${today}`)).balancePaise;

    // A goal: saving moves money out of the account but is not spending.
    const goal = await call("POST", "/goals", { name: "Trip", targetPaise: 2_000_000 });
    await call("POST", `/goals/${goal.id}/contribute?today=${today}`, { amountPaise: 500_000, accountId: account.id });
    await call("POST", `/goals/${goal.id}/contribute?today=${today}`, { amountPaise: -100_000, accountId: account.id });
    expect((await all()).map((t) => [t.sourceType, t.amountPaise]).sort((a, b) => a[1] - b[1])).toEqual([["GOAL", -500_000], ["GOAL", 100_000]]);
    expect(await spent()).toBe(0);
    const saved = async () => (await call("GET", "/goals")).items?.find((g: any) => g.id === goal.id)?.savedPaise ?? (await call("GET", "/backup")).goals.find((g: any) => g.id === goal.id).savedPaise;
    expect(await saved()).toBe(400_000);
    // Deleting an entry in Activity changes the goal; Undo puts both back.
    const added = (await all()).find((t) => t.amountPaise === 100_000);
    await call("DELETE", `/transactions/${added.id}`);
    expect(await saved()).toBe(500_000);
    await call("POST", "/transactions/restore", added);
    expect(await saved()).toBe(400_000);
    // Deleting the goal (this used to fail on the phone) takes its entries with it.
    await call("DELETE", `/goals/${goal.id}`);
    expect(await all()).toHaveLength(0);

    // A loan: the money arrives, and the payment due today is recorded once.
    await call("POST", `/loans?today=${today}`, { name: "Bike", principalPaise: 1_200_000, annualRatePct: 0, months: 12, firstPaymentDate: today, accountId: account.id, received: true });
    await call("POST", `/recurring/run?today=${today}`, {});
    expect((await all()).map((t) => t.amountPaise).sort((a, b) => a - b)).toEqual([-100_000, 1_200_000]);
    const loan = (await call("GET", `/loans?today=${today}`)).items[0];
    expect([loan.outstandingPaise, loan.paidCount]).toEqual([1_100_000, 1]);

    // A subscription: today's charge is recorded and counts in its category.
    await call("POST", `/subscriptions?today=${today}`, { name: "Netflix", amountPaise: 19_900, cadence: "MONTHLY", nextDate: today, accountId: account.id });
    await call("POST", `/recurring/run?today=${today}`, {});
    expect((await all()).filter((t) => t.sourceType === "SUBSCRIPTION")).toHaveLength(1);
    expect(await spent()).toBe(119_900);
    const before = await balance();
    const sub = (await call("GET", "/backup")).subscriptions[0];
    await call("DELETE", `/subscriptions/${sub.id}`);
    expect((await all()).filter((t) => t.sourceType === null)).toHaveLength(1); // the charge stays, unlinked
    expect(await balance()).toBe(before);
    await call("DELETE", `/loans/${loan.id}`);
    expect((await all()).map((t) => t.amountPaise)).toEqual([-19_900]);

    // Tags: found by search, renamed and removed everywhere.
    await call("POST", "/transactions", { accountId: account.id, type: "DEBIT", amountPaise: 5000, description: "Cab", date: today, tags: ["work"], note: "airport run" });
    expect(await call("GET", "/transactions?q=wor")).toHaveLength(1);
    expect(await call("GET", "/transactions?q=airport")).toHaveLength(1);
    expect(await call("GET", "/transactions/tags")).toEqual([{ tag: "work", count: 1 }]);
    await call("POST", "/transactions/tags/rename", { from: "work", to: "office" });
    expect(await call("GET", "/transactions?tag=office")).toHaveLength(1);
    await call("POST", "/transactions/tags/delete", { tag: "office" });
    expect(await call("GET", "/transactions/tags")).toEqual([]);

    // A backup keeps the links.
    await call("POST", `/subscriptions?today=${today}`, { name: "Gym", amountPaise: 100_000, cadence: "MONTHLY", nextDate: today, accountId: account.id });
    const file = await call("GET", "/backup");
    await call("POST", "/backup/restore", { confirm: "REPLACE", backup: file });
    const linked = (await all()).find((t) => t.sourceType === "SUBSCRIPTION");
    expect((await call("GET", "/backup")).subscriptions.find((x: any) => x.id === linked.sourceId)?.merchant).toBe("Gym");
  });

  it("emails one-time codes safely", async () => {
    const { outbox } = await import("../../../api/src/services/mailer");
    outbox.length = 0;
    await call("POST", "/auth/register", { email: "otp@example.com", password: "old-password-1" });
    const codeOf = () => outbox.at(-1)!.text.match(/is (\d{6})/)![1]!;

    // An unknown email gets the same answer and no mail.
    expect(await call("POST", "/auth/otp/request", { email: "nobody@example.com" })).toEqual({ ok: true });
    expect(outbox).toHaveLength(0);

    await call("POST", "/auth/otp/request", { email: "OTP@example.com" });
    expect(outbox).toHaveLength(1);
    const first = codeOf();
    // A newer code replaces the old one.
    await call("POST", "/auth/otp/request", { email: "otp@example.com" });
    const second = codeOf();
    const wrong = second === "000000" ? "111111" : "000000";
    const reset = (code: string) => handle("/api/auth/otp/reset", { method: "POST", body: JSON.stringify({ email: "otp@example.com", code, newPassword: "new-password-9" }) });
    if (first !== second) expect((await reset(first)).status).toBe(400);
    // Five wrong tries burn the code, even for the right one afterwards.
    for (let i = 0; i < 5; i++) expect((await reset(wrong)).status).toBe(400);
    expect((await reset(second)).status).toBe(400);

    // A fresh code works once, and the new password then signs in.
    await call("POST", "/auth/otp/request", { email: "otp@example.com" });
    const good = codeOf();
    expect((await reset(good)).status).toBe(200);
    expect((await reset(good)).status).toBe(400);
    expect((await handle("/api/auth/login", { method: "POST", body: JSON.stringify({ email: "otp@example.com", password: "new-password-9" }) })).status).toBe(200);

    // Only three emails an hour per address.
    outbox.length = 0;
    for (let i = 0; i < 5; i++) await call("POST", "/auth/otp/request", { email: "otp@example.com" });
    expect(outbox.length).toBeLessThanOrEqual(3);

    // Verifying the signed-in account's own email.
    outbox.length = 0;
    await call("POST", "/auth/otp/send-verify", {});
    expect(outbox.at(-1)!.to).toBe("otp@example.com");
    expect((await handle("/api/auth/otp/verify", { method: "POST", body: JSON.stringify({ code: "123456" }) })).status).toBe(400);
    await call("POST", "/auth/otp/verify", { code: codeOf() });
    expect((await call("GET", "/auth/me")).emailVerified).toBe(true);
  });
});
