import { z } from "zod";
import { MAX_PAISE, TOO_BIG, isRealMonth } from "@fin/shared";
import { createHash, randomUUID } from "node:crypto";

/**
 * Backup file format and the (pure) work of turning one back into rows.
 * IDs are kept when they are free, so restoring into your own account changes nothing and re-importing
 * a bank statement still recognises duplicates. IDs already in use elsewhere get new ones.
 */
export const BACKUP_VERSION = 2;

const id = z.string().min(1).max(100);
const text = (max = 500) => z.string().max(max);
const paise = z.number().int().min(-MAX_PAISE, TOO_BIG).max(MAX_PAISE, TOO_BIG);
const when = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Not a date");
const cadence = z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"]);
const method = z.enum(["UPI", "CARD", "CASH", "BANK"]).nullish();
const list = <T extends z.ZodTypeAny>(item: T) => z.array(item).max(100_000).default([]);

export const backupSchema = z.object({
  version: z.number().int().max(BACKUP_VERSION, "This backup is from a newer version of Kaasu").optional(),
  monthlyBudgetPaise: paise.nullish(),
  accounts: z.array(z.object({ id, name: text(), type: z.enum(["BANK", "CREDIT_CARD", "CASH", "WALLET", "INVESTMENT"]), currency: text(10).default("INR"), openingBalancePaise: paise.default(0) })).max(1000),
  categories: z.array(z.object({ id, name: text(), icon: text(60), isIncome: z.boolean().default(false), color: text(40).nullish(), hidden: z.boolean().default(false), isCustom: z.boolean().default(false) })).max(1000),
  transactions: z.array(z.object({
    id, accountId: id, date: when, description: text(1000), merchant: text(1000), amountPaise: paise, categoryId: id.nullish(), needsReview: z.boolean().default(false),
    dedupeHash: text(200), method, tags: z.array(text(100)).max(50).default([]), note: text(2000).nullish(), occurredAt: when.nullish(), recurringId: id.nullish(),
    categorySource: text(20).nullish(), confidence: z.number().int().nullish(), sourceType: z.enum(["LOAN", "GOAL", "SUBSCRIPTION"]).nullish(), sourceId: id.nullish(),
  })).max(100_000),
  recurring: list(z.object({ id, accountId: id, description: text(1000), amountPaise: paise, cadence, nextDate: when, endDate: when.nullish(), method, categoryId: id.nullish(), active: z.boolean().default(true) })),
  rules: list(z.object({ match: text(), categoryId: id, priority: z.number().int().default(0) })),
  merchantMemory: list(z.object({ merchant: text(1000), categoryId: id })),
  budgets: list(z.object({ categoryId: id, month: z.string().refine(isRealMonth, "Not a month"), limitPaise: paise })),
  subscriptions: list(z.object({
    id: id.optional(), accountId: id.nullish(), merchant: text(), cadence, amountPaise: paise, previousAmountPaise: paise.nullish(), nextDate: when, status: text(20).default("ACTIVE"), source: text(20).default("MANUAL"),
    method, categoryId: id.nullish(), reminderDays: z.number().int().min(0).max(60).nullish(), notes: text(2000).nullish(), logoKey: text(60).nullish(), domain: text(200).nullish(),
  })),
  holdings: list(z.object({ name: text(), assetClass: text(40), quantity: z.number().nullish(), investedPaise: paise, currentValuePaise: paise, valueUpdatedAt: when.optional() })),
  goals: list(z.object({
    id: id.optional(), name: text(), icon: text(60), targetPaise: paise, savedPaise: paise.default(0), kind: text(20).default("SAVINGS"), coverMonths: z.number().int().nullish(), deadline: when.nullish(),
    contributions: list(z.object({ amountPaise: paise, date: when, transactionId: id.nullish() })),
  })),
  ious: list(z.object({ counterparty: text(), direction: z.enum(["OWED_TO_ME", "I_OWE"]), amountPaise: paise, settledPaise: paise.default(0), note: text(2000).nullish(), splitId: text(100).nullish(), dueDate: when.nullish(), settledAt: when.nullish(), createdAt: when.optional() })),
  challenges: list(z.object({ startDate: when, days: z.number().int().min(1).max(366), createdAt: when.optional() })),
  loans: list(z.object({ id: id.optional(), accountId: id.nullish(), assumedPaid: z.number().int().min(0).default(0), postedThrough: when.nullish(), name: text(), principalPaise: paise, annualRatePct: z.number().min(0).max(100), months: z.number().int().min(1).max(480), firstPaymentDate: when, emiPaise: paise })),
  mappingTemplates: list(z.object({ bankName: text(), mapping: z.record(z.string(), z.unknown()) })),
});
export type Backup = z.infer<typeof backupSchema>;

export class BackupError extends Error {}

const date = (s: string) => new Date(s);
const maybeDate = (s: string | null | undefined) => (s ? new Date(s) : null);
const IMPORT_HASH = /^[0-9a-f]{32}$/;

/** Same recipe as the CSV importer, which mixes the account ID into the fingerprint. */
function importHash(accountId: string, day: string, amount: number, description: string, n: number) {
  return createHash("sha256").update(`${accountId}|${day}|${amount}|${description.toLowerCase().replace(/\s+/g, " ")}|${n}`).digest("hex").slice(0, 32);
}

export function planRestore(b: Backup, userId: string, takenIds: Set<string>, newId: () => string = randomUUID) {
  const mapper = (rows: { id: string }[]) => new Map(rows.map((r) => [r.id, takenIds.has(r.id) ? newId() : r.id]));
  const accountIds = mapper(b.accounts);
  const categoryIds = mapper(b.categories);
  const recurringIds = mapper(b.recurring);
  const txnIds = mapper(b.transactions);
  const sourceIds = mapper([...b.loans, ...b.goals, ...b.subscriptions].flatMap((r) => (r.id ? [{ id: r.id }] : [])));
  const own = (old: string | undefined) => (old ? { id: sourceIds.get(old)! } : {});
  const linkedAccount = (old: string | null | undefined) => (old ? accountIds.get(old) ?? null : null);

  const account = (old: string) => {
    const found = accountIds.get(old);
    if (!found) throw new BackupError("The file refers to an account it doesn't contain");
    return found;
  };
  const category = (old: string | null | undefined) => (old ? categoryIds.get(old) ?? null : null);
  /** For rows that are meaningless without their category. */
  const withCategory = <T extends { categoryId: string }>(rows: T[]) => rows.flatMap((r) => (categoryIds.has(r.categoryId) ? [{ ...r, userId, categoryId: categoryIds.get(r.categoryId)! }] : []));

  const seen = new Map<string, number>();
  return {
    monthlyBudgetPaise: b.monthlyBudgetPaise ?? null,
    accounts: b.accounts.map((a) => ({ ...a, id: accountIds.get(a.id)!, userId })),
    categories: b.categories.map((c) => ({ ...c, id: categoryIds.get(c.id)!, userId })),
    recurring: b.recurring.map((r) => ({ ...r, id: recurringIds.get(r.id)!, userId, accountId: account(r.accountId), categoryId: category(r.categoryId), nextDate: date(r.nextDate), endDate: maybeDate(r.endDate) })),
    transactions: b.transactions.map((t) => {
      const accountId = account(t.accountId);
      const recurringId = t.recurringId ? recurringIds.get(t.recurringId) ?? null : null;
      let dedupeHash = t.dedupeHash;
      if (accountId !== t.accountId && IMPORT_HASH.test(dedupeHash)) {
        const day = t.date.slice(0, 10);
        const key = `${accountId}|${day}|${t.amountPaise}|${t.description.toLowerCase().replace(/\s+/g, " ")}`;
        const n = (seen.get(key) ?? 0) + 1;
        seen.set(key, n);
        dedupeHash = importHash(accountId, day, t.amountPaise, t.description, n);
      } else if (recurringId && t.recurringId && recurringId !== t.recurringId) {
        dedupeHash = dedupeHash.replace(t.recurringId, recurringId);
      }
      return { ...t, id: txnIds.get(t.id)!, userId, accountId, categoryId: category(t.categoryId), recurringId, dedupeHash, sourceId: t.sourceId ? sourceIds.get(t.sourceId) ?? null : null, sourceType: t.sourceId && sourceIds.has(t.sourceId) ? t.sourceType : null, date: date(t.date), occurredAt: maybeDate(t.occurredAt) };
    }),
    rules: withCategory(b.rules),
    merchantMemory: withCategory(b.merchantMemory),
    budgets: withCategory(b.budgets),
    subscriptions: b.subscriptions.map((s) => ({ ...s, ...own(s.id), accountId: linkedAccount(s.accountId), userId, categoryId: category(s.categoryId), nextDate: date(s.nextDate) })),
    holdings: b.holdings.map((h) => ({ ...h, userId, valueUpdatedAt: h.valueUpdatedAt ? date(h.valueUpdatedAt) : undefined })),
    goals: b.goals.map(({ contributions, ...g }) => ({ ...g, ...own(g.id), userId, deadline: maybeDate(g.deadline), contributions: { create: contributions.map((c) => ({ amountPaise: c.amountPaise, date: date(c.date), transactionId: c.transactionId ? txnIds.get(c.transactionId) ?? null : null })) } })),
    ious: b.ious.map((i) => ({ ...i, userId, dueDate: maybeDate(i.dueDate), settledAt: maybeDate(i.settledAt), createdAt: i.createdAt ? date(i.createdAt) : undefined })),
    challenges: b.challenges.map((c) => ({ ...c, userId, startDate: date(c.startDate), createdAt: c.createdAt ? date(c.createdAt) : undefined })),
    loans: b.loans.map((l) => ({ ...l, ...own(l.id), accountId: linkedAccount(l.accountId), postedThrough: maybeDate(l.postedThrough), userId, firstPaymentDate: date(l.firstPaymentDate) })),
    mappingTemplates: b.mappingTemplates.map((m) => ({ userId, bankName: m.bankName, mapping: m.mapping as object })),
  };
}
