import { Router } from "express";
import { z } from "zod";
import {
  PAYMENT_METHODS, TRANSACTION_SORTS, TRANSACTION_TYPES, recurringInputSchema, signedAmount, transactionEditSchema, transactionEntrySchema,
  transactionInputSchema, transactionRestoreSchema, ym, ymd as dateText, type CategorySuggestion,
} from "@fin/shared";
import type { Prisma, Transaction as Row } from "@prisma/client";
import { prisma } from "../db/prisma";
import { HttpError, parseBody, requireAuth, uid, wrap } from "../middleware/common";
import { needsReviewFor, suggestCategory } from "../services/categorizer";
import { normalizeMerchant } from "../services/merchant";
import { dueOccurrences, isFinished } from "../services/recurringTx";
import { addCycle } from "../services/subscriptions";
import { ensureDefaultCategories } from "./categories";
import { notGoal, postDue } from "../services/links";
import { goalTransactionAdded, goalTransactionRemoved } from "../services/goalLink";

export const transactionsRouter = Router();
transactionsRouter.use(requireAuth);

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const todayOf = (q: unknown) => (typeof q === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : ymd(new Date()));

const out = (t: Row) => ({ ...t, date: ymd(t.date), occurredAt: t.occurredAt ? t.occurredAt.toISOString() : null });

async function ownedAccount(userId: string, accountId: string) {
  if (!(await prisma.account.findFirst({ where: { id: accountId, userId }, select: { id: true } }))) throw new HttpError(404, "Account not found");
}
async function ownedCategory(userId: string, categoryId: string) {
  const c = await prisma.category.findFirst({ where: { id: categoryId, userId }, select: { id: true } });
  if (!c) throw new HttpError(400, "Unknown category");
}

/** Picking a category teaches Kaasu: future transactions from this merchant use it. */
async function learn(userId: string, merchant: string, categoryId: string) {
  await prisma.merchantMemory.upsert({
    where: { userId_merchant: { userId, merchant } },
    update: { categoryId },
    create: { userId, merchant, categoryId },
  });
  await prisma.transaction.updateMany({ where: { userId, merchant, categoryId: null }, data: { categoryId, needsReview: false, categorySource: "MEMORY", confidence: 90 } });
}

async function suggest(userId: string, description: string, amountPaise?: number): Promise<CategorySuggestion> {
  await ensureDefaultCategories(userId);
  const [rules, memory, cats] = await Promise.all([
    prisma.rule.findMany({ where: { userId } }),
    prisma.merchantMemory.findMany({ where: { userId } }),
    prisma.category.findMany({ where: { userId }, select: { id: true, name: true } }),
  ]);
  const s = suggestCategory({ description, merchant: normalizeMerchant(description), amountPaise }, rules, new Map(memory.map((m) => [m.merchant, m.categoryId])), new Map(cats.map((c) => [c.name, c.id])));
  return { categoryId: s.categoryId, source: s.source, confidence: s.confidence };
}

// ---------- List with filters and paging ----------
const num = z.coerce.number().int().min(0);
const listQuery = z.object({
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  month: ym.optional(),
  from: dateText.optional(),
  to: dateText.optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  min: num.optional(),
  max: num.optional(),
  q: z.string().trim().max(80).optional(),
  tag: z.string().trim().max(30).optional(),
  needsReview: z.enum(["true", "false"]).optional(),
  sort: z.enum(TRANSACTION_SORTS).default("date_desc"),
  cursor: num.default(0),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

transactionsRouter.get(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const parsed = listQuery.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad filter");
    const f = parsed.data;

    const and: Prisma.TransactionWhereInput[] = [{ userId }];
    if (f.q) {
      // Typing part of a tag, with or without its #, finds it too.
      const want = f.q.replace(/^#/, "").toLowerCase();
      const tags = (await tagCounts(userId)).map((t) => t.tag).filter((t) => t.toLowerCase().includes(want));
      and.push({ OR: [{ description: { contains: f.q, mode: "insensitive" } }, { merchant: { contains: f.q, mode: "insensitive" } }, { note: { contains: f.q, mode: "insensitive" } }, ...(tags.length ? [{ tags: { hasSome: tags } }] : [])] });
    }
    if (f.accountId) and.push({ accountId: f.accountId });
    if (f.categoryId) and.push({ categoryId: f.categoryId === "none" ? null : f.categoryId });
    if (f.needsReview === "true") and.push({ needsReview: true });
    if (f.method) and.push({ method: f.method });
    if (f.tag) and.push({ tags: { has: f.tag } });
    if (f.type === "DEBIT") and.push({ amountPaise: { lt: 0 } });
    if (f.type === "CREDIT") and.push({ amountPaise: { gt: 0 } });
    if (f.month) {
      const [y, m] = f.month.split("-").map(Number);
      and.push({ date: { gte: new Date(Date.UTC(y!, m! - 1, 1)), lt: new Date(Date.UTC(y!, m!, 1)) } });
    }
    if (f.from) and.push({ date: { gte: day(f.from) } });
    if (f.to) and.push({ date: { lte: day(f.to) } });
    // Amount range applies to the size of the amount, whether it was money in or out.
    if (f.min !== undefined) and.push({ OR: [{ amountPaise: { gte: f.min } }, { amountPaise: { lte: -f.min } }] });
    if (f.max !== undefined) and.push({ amountPaise: { gte: -f.max, lte: f.max } });
    const where: Prisma.TransactionWhereInput = { AND: and };

    const orderBy: Prisma.TransactionOrderByWithRelationInput[] =
      f.sort === "date_asc" ? [{ date: "asc" }, { occurredAt: "asc" }, { createdAt: "asc" }, { id: "asc" }]
      : f.sort === "spend_desc" ? [{ amountPaise: "asc" }, { date: "desc" }, { id: "asc" }]
      : f.sort === "income_desc" ? [{ amountPaise: "desc" }, { date: "desc" }, { id: "asc" }]
      : [{ date: "desc" }, { occurredAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "asc" }];

    // Without `limit` the response is the plain array older screens expect (capped at 500).
    if (f.limit === undefined) {
      res.json((await prisma.transaction.findMany({ where, orderBy, take: 500 })).map(out));
      return;
    }
    const [rows, total, inAgg, outAgg] = await Promise.all([
      prisma.transaction.findMany({ where, orderBy, skip: f.cursor, take: f.limit + 1 }),
      prisma.transaction.count({ where }),
      prisma.transaction.aggregate({ where: { AND: [where, notGoal, { amountPaise: { gt: 0 } }] }, _sum: { amountPaise: true } }),
      prisma.transaction.aggregate({ where: { AND: [where, notGoal, { amountPaise: { lt: 0 } }] }, _sum: { amountPaise: true } }),
    ]);
    const more = rows.length > f.limit;
    res.json({
      items: rows.slice(0, f.limit).map(out),
      nextCursor: more ? f.cursor + f.limit : null,
      total,
      totals: { inPaise: inAgg._sum.amountPaise ?? 0, outPaise: -(outAgg._sum.amountPaise ?? 0) },
    });
  }),
);

transactionsRouter.get(
  "/suggest",
  wrap(async (req, res) => {
    const description = String(req.query.description ?? "").trim().slice(0, 300);
    if (description.length < 2) return void res.json({ categoryId: null, source: null, confidence: 0 });
    const type = req.query.type === "CREDIT" ? 1 : req.query.type === "DEBIT" ? -1 : undefined;
    res.json(await suggest(uid(req), description, type));
  }),
);

// ---------- Create ----------
transactionsRouter.post(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    // Older clients send a signed amount without `type`.
    if (req.body && typeof req.body === "object" && !("type" in req.body)) {
      const legacy = transactionInputSchema.safeParse(req.body);
      if (!legacy.success) throw new HttpError(400, legacy.error.issues[0]?.message ?? "Invalid transaction");
      req.body = { ...legacy.data, type: legacy.data.amountPaise < 0 ? "DEBIT" : "CREDIT", amountPaise: Math.abs(legacy.data.amountPaise) || 1 };
    }
    const b = parseBody(transactionEntrySchema, req.body);
    await ownedAccount(userId, b.accountId);
    if (b.categoryId) await ownedCategory(userId, b.categoryId);

    const amountPaise = signedAmount(b.type, b.amountPaise);
    const merchant = normalizeMerchant(b.description);
    const s = b.categoryId ? null : await suggest(userId, b.description, amountPaise);
    const created = await prisma.transaction.create({
      data: {
        userId, accountId: b.accountId, date: day(b.date), occurredAt: b.time ? new Date(`${b.date}T${b.time}:00Z`) : null,
        description: b.description, merchant, amountPaise, method: b.method ?? null, tags: b.tags, note: b.note ?? null,
        categoryId: b.categoryId ?? s?.categoryId ?? null,
        categorySource: b.categoryId ? "MANUAL" : s?.source ?? null,
        confidence: b.categoryId ? null : s?.source ? s.confidence : null,
        needsReview: b.categoryId ? false : needsReviewFor({ categoryId: s?.categoryId ?? null, source: s?.source ?? null, confidence: s?.confidence ?? 0 }),
        dedupeHash: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      },
    });
    if (b.categoryId) await learn(userId, merchant, b.categoryId);
    if (b.repeat) {
      await prisma.recurringTransaction.create({
        data: {
          userId, accountId: b.accountId, description: b.description, amountPaise, cadence: b.repeat.cadence,
          nextDate: day(addCycle(b.date, b.repeat.cadence)), endDate: b.repeat.endDate ? day(b.repeat.endDate) : null,
          method: b.method ?? null, categoryId: created.categoryId,
        },
      });
    }
    res.status(201).json(out(created));
  }),
);

// ---------- Edit ----------
// ---------- Tags ----------
async function tagCounts(userId: string) {
  const rows = await prisma.transaction.findMany({ where: { userId, NOT: { tags: { isEmpty: true } } }, select: { tags: true } });
  const count = new Map<string, number>();
  for (const r of rows) for (const t of r.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count].map(([tag, used]) => ({ tag, count: used })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Change one tag on everything that carries it; `to` null removes it. */
async function retag(userId: string, from: string, to: string | null) {
  const rows = await prisma.transaction.findMany({ where: { userId, tags: { has: from } }, select: { id: true, tags: true } });
  await prisma.$transaction(rows.map((r) => prisma.transaction.update({
    where: { id: r.id },
    data: { tags: [...new Set(r.tags.flatMap((t) => (t !== from ? [t] : to ? [to] : [])))] },
  })));
  return rows.length;
}

const tagName = z.string().trim().min(1, "Type a tag").max(30, "Keep tags under 30 letters");

transactionsRouter.get(
  "/tags",
  wrap(async (req, res) => {
    res.json(await tagCounts(uid(req)));
  }),
);

transactionsRouter.post(
  "/tags/rename",
  wrap(async (req, res) => {
    const b = parseBody(z.object({ from: z.string().min(1), to: tagName }), req.body);
    res.json({ changed: await retag(uid(req), b.from, b.to.replace(/^#/, "")) });
  }),
);

transactionsRouter.post(
  "/tags/delete",
  wrap(async (req, res) => {
    const b = parseBody(z.object({ tag: z.string().min(1) }), req.body);
    res.json({ changed: await retag(uid(req), b.tag, null) });
  }),
);

transactionsRouter.patch(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const id = String(req.params.id);
    const p = parseBody(transactionEditSchema, req.body);
    const existing = await prisma.transaction.findFirst({ where: { id, userId } });
    if (!existing) throw new HttpError(404, "Transaction not found");
    if (p.accountId) await ownedAccount(userId, p.accountId);
    if (p.categoryId) await ownedCategory(userId, p.categoryId);

    const data: Prisma.TransactionUncheckedUpdateInput = {};
    if (p.accountId !== undefined) data.accountId = p.accountId;
    if (p.description !== undefined) { data.description = p.description; data.merchant = normalizeMerchant(p.description); }
    if (p.type !== undefined || p.amountPaise !== undefined) {
      const type = p.type ?? (existing.amountPaise < 0 ? "DEBIT" : "CREDIT");
      data.amountPaise = signedAmount(type, p.amountPaise ?? Math.abs(existing.amountPaise));
    }
    const newDate = p.date ?? ymd(existing.date);
    if (p.date !== undefined) data.date = day(p.date);
    if (p.time !== undefined) data.occurredAt = p.time ? new Date(`${newDate}T${p.time}:00Z`) : null;
    else if (p.date !== undefined && existing.occurredAt) data.occurredAt = new Date(`${newDate}T${existing.occurredAt.toISOString().slice(11, 16)}:00Z`);
    if (p.method !== undefined) data.method = p.method;
    if (p.tags !== undefined) data.tags = p.tags;
    if (p.note !== undefined) data.note = p.note;
    if (p.needsReview !== undefined) data.needsReview = p.needsReview;
    if (p.categoryId !== undefined) {
      data.categoryId = p.categoryId;
      data.needsReview = p.categoryId === null;
      data.categorySource = p.categoryId ? "MANUAL" : null;
      data.confidence = null;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await goalTransactionRemoved(tx, existing);
      const row = await tx.transaction.update({ where: { id }, data });
      await goalTransactionAdded(tx, row);
      return row;
    });
    if (p.categoryId) await learn(userId, updated.merchant, p.categoryId);
    res.json(out(await prisma.transaction.findUniqueOrThrow({ where: { id } })));
  }),
);

// ---------- Delete and undo ----------
/** Returns the deleted row so the client can offer Undo by posting it back to /restore. */
transactionsRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const row = await prisma.transaction.findFirst({ where: { id: String(req.params.id), userId } });
    if (!row) throw new HttpError(404, "Transaction not found");
    await prisma.$transaction(async (tx) => {
      await goalTransactionRemoved(tx, row);
      await tx.transaction.delete({ where: { id: row.id } });
    });
    res.json(out(row));
  }),
);

transactionsRouter.post(
  "/restore",
  wrap(async (req, res) => {
    const userId = uid(req);
    const b = parseBody(transactionRestoreSchema, req.body);
    await ownedAccount(userId, b.accountId);
    if (b.categoryId) await ownedCategory(userId, b.categoryId).catch(() => { b.categoryId = null; b.needsReview = true; });
    if (await prisma.transaction.findUnique({ where: { id: b.id }, select: { id: true } })) throw new HttpError(409, "That transaction is already back");
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.transaction.create({ data: { ...b, userId, date: day(b.date), occurredAt: b.occurredAt ? new Date(b.occurredAt) : null, recurringId: null } });
      await goalTransactionAdded(tx, row);
      return row;
    });
    res.status(201).json(out(created));
  }),
);

// ---------- Recurring transactions ----------
export const recurringRouter = Router();
recurringRouter.use(requireAuth);

const recOut = (r: { id: string; accountId: string; description: string; amountPaise: number; cadence: string; nextDate: Date; endDate: Date | null; method: string | null; categoryId: string | null; active: boolean }) => ({
  ...r, nextDate: ymd(r.nextDate), endDate: r.endDate ? ymd(r.endDate) : null,
});

recurringRouter.get(
  "/",
  wrap(async (req, res) => {
    res.json((await prisma.recurringTransaction.findMany({ where: { userId: uid(req) }, orderBy: { nextDate: "asc" } })).map(recOut));
  }),
);

recurringRouter.post(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const b = parseBody(recurringInputSchema, req.body);
    await ownedAccount(userId, b.accountId);
    if (b.categoryId) await ownedCategory(userId, b.categoryId);
    const r = await prisma.recurringTransaction.create({
      data: { userId, accountId: b.accountId, description: b.description, amountPaise: signedAmount(b.type, b.amountPaise), cadence: b.cadence, nextDate: day(b.nextDate), endDate: b.endDate ? day(b.endDate) : null, method: b.method ?? null, categoryId: b.categoryId ?? null },
    });
    res.status(201).json(recOut(r));
  }),
);

recurringRouter.patch(
  "/:id",
  wrap(async (req, res) => {
    const { active } = parseBody(z.object({ active: z.boolean() }), req.body);
    const r = await prisma.recurringTransaction.updateMany({ where: { id: String(req.params.id), userId: uid(req) }, data: { active } });
    if (!r.count) throw new HttpError(404, "Recurring transaction not found");
    res.json({ ok: true });
  }),
);

recurringRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const r = await prisma.recurringTransaction.deleteMany({ where: { id: String(req.params.id), userId: uid(req) } });
    if (!r.count) throw new HttpError(404, "Recurring transaction not found");
    res.status(204).end();
  }),
);

/**
 * Create the transactions that have fallen due. Safe to call any number of times: every occurrence has a
 * fixed dedupe hash, so the same day is never created twice.
 */
recurringRouter.post(
  "/run",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const templates = await prisma.recurringTransaction.findMany({ where: { userId, active: true, nextDate: { lte: day(today) } } });
    let created = 0;
    for (const t of templates) {
      const due = dueOccurrences(ymd(t.nextDate), t.cadence, t.endDate ? ymd(t.endDate) : null, today);
      if (due.dates.length) {
        const merchant = normalizeMerchant(t.description);
        const r = await prisma.transaction.createMany({
          data: due.dates.map((d) => ({
            userId, accountId: t.accountId, date: day(d), description: t.description, merchant, amountPaise: t.amountPaise, method: t.method,
            categoryId: t.categoryId, needsReview: !t.categoryId, categorySource: t.categoryId ? "MANUAL" : null, recurringId: t.id, dedupeHash: `rec-${t.id}-${d}`,
          })),
          skipDuplicates: true,
        });
        created += r.count;
      }
      await prisma.recurringTransaction.update({ where: { id: t.id }, data: { nextDate: day(due.nextDate), active: !isFinished(due.nextDate, t.endDate ? ymd(t.endDate) : null) } });
    }
    res.json({ created: created + (await postDue(userId, today)) });
  }),
);
