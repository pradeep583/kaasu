import { describe, expect, it } from "vitest";
import { BackupError, backupSchema, planRestore } from "../src/services/backup";
import { withDedupeHashes } from "../src/services/importer/csv";

const row = { date: "2026-12-01", description: "UPI/ZOMATO", amountPaise: -48650 };
const [hashed] = withDedupeHashes("acc", [row as never]) as { dedupeHash: string }[];

const file = backupSchema.parse({
  version: 2,
  accounts: [{ id: "acc", name: "Savings", type: "BANK" }],
  categories: [{ id: "cat", name: "Food", icon: "coffee" }],
  transactions: [{ id: "t1", accountId: "acc", categoryId: "cat", merchant: "ZOMATO", dedupeHash: hashed!.dedupeHash, ...row }],
  rules: [{ match: "zom", categoryId: "cat" }, { match: "ghost", categoryId: "gone" }],
  goals: [{ name: "Goa", icon: "plane", targetPaise: 100, contributions: [{ amountPaise: 50, date: "2026-12-01" }] }],
});

describe("restoring a backup", () => {
  it("keeps IDs and duplicate fingerprints when they're free", () => {
    const p = planRestore(file, "me", new Set());
    expect(p.accounts[0]!.id).toBe("acc");
    expect(p.transactions[0]).toMatchObject({ id: "t1", accountId: "acc", categoryId: "cat", userId: "me", dedupeHash: hashed!.dedupeHash });
  });

  it("gives new IDs when taken, keeps links, and rebuilds fingerprints so re-imports still match", () => {
    let n = 0;
    const p = planRestore(file, "me", new Set(["acc", "cat", "t1"]), () => `new${++n}`);
    const t = p.transactions[0]!;
    expect(t.accountId).toBe(p.accounts[0]!.id);
    expect(t.categoryId).toBe(p.categories[0]!.id);
    expect(t.accountId).not.toBe("acc");
    const [again] = withDedupeHashes(t.accountId, [row as never]) as { dedupeHash: string }[];
    expect(t.dedupeHash).toBe(again!.dedupeHash);
  });

  it("drops rules whose category is missing and carries goal history", () => {
    const p = planRestore(file, "me", new Set());
    expect(p.rules.map((r) => r.match)).toEqual(["zom"]);
    expect(p.goals[0]!.contributions.create).toHaveLength(1);
  });

  it("refuses a transaction pointing at an account that isn't there", () => {
    expect(() => planRestore({ ...file, accounts: [] }, "me", new Set())).toThrow(BackupError);
  });

  it("rejects files that aren't backups or come from a newer version", () => {
    expect(backupSchema.safeParse({ hello: "world" }).success).toBe(false);
    expect(backupSchema.safeParse({ version: 99, accounts: [], categories: [], transactions: [] }).success).toBe(false);
  });
});
