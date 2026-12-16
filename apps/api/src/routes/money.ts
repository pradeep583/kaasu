import { Router } from "express";
import {
  accountSchema,
  budgetUpsertSchema,
  holdingInputSchema,
  holdingPatchSchema,
  importCommitSchema,
  importPreviewSchema,
  isRealMonth,
  ruleInputSchema,
  type ImportPreview,
} from "@fin/shared";
import { prisma } from "../db/prisma";
import { HttpError, parseBody, requireAuth, uid, wrap } from "../middleware/common";
import { applyMapping, parseCsvText, withDedupeHashes } from "../services/importer/csv";
import { needsReviewFor, suggestCategory } from "../services/categorizer";
import { detectSubscriptions } from "../services/recurring";
import { notGoal } from "../services/links";
import { categoryLimitProblem, previousMonths, suggestBudgets } from "../services/budgets";
import { summarizeHoldings } from "../services/investments";
import { buildNetWorth } from "../services/networth";
import { loanView } from "./loans";

export const moneyRouter = Router();
moneyRouter.use(requireAuth);

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const monthOf = (d: Date) => ymd(d).slice(0, 7);

async function ownedAccount(userId: string, accountId: string) {
  const acc = await prisma.account.findFirst({ where: { id: accountId, userId } });
  if (!acc) throw new HttpError(404, "Account not found");
  return acc;
}

// ---------- Investments (manual holdings; no prices are fetched and nothing is traded) ----------
const holdingOut = (h: { id: string; name: string; assetClass: string; quantity: number | null; investedPaise: number; currentValuePaise: number; valueUpdatedAt: Date }) => ({
  ...h,
  valueUpdatedAt: h.valueUpdatedAt.toISOString(),
});

moneyRouter.get(
  "/holdings",
  wrap(async (req, res) => {
    const holdings = await prisma.holding.findMany({ where: { userId: uid(req) }, orderBy: { currentValuePaise: "desc" } });
    res.json({ holdings: holdings.map(holdingOut), summary: summarizeHoldings(holdings) });
  }),
);

moneyRouter.post(
  "/holdings",
  wrap(async (req, res) => {
    const data = parseBody(holdingInputSchema, req.body);
    res.status(201).json(holdingOut(await prisma.holding.create({ data: { ...data, quantity: data.quantity ?? null, userId: uid(req) } })));
  }),
);

moneyRouter.patch(
  "/holdings/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const data = parseBody(holdingPatchSchema, req.body);
    const existing = await prisma.holding.findFirst({ where: { id: req.params.id, userId } });
    if (!existing) throw new HttpError(404, "Holding not found");
    const valueChanged = data.currentValuePaise !== undefined && data.currentValuePaise !== existing.currentValuePaise;
    const saved = await prisma.holding.update({
      where: { id: existing.id },
      data: { ...data, quantity: data.quantity === undefined ? undefined : data.quantity, ...(valueChanged ? { valueUpdatedAt: new Date() } : {}) },
    });
    res.json(holdingOut(saved));
  }),
);

moneyRouter.delete(
  "/holdings/:id",
  wrap(async (req, res) => {
    const r = await prisma.holding.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
    if (!r.count) throw new HttpError(404, "Holding not found");
    res.status(204).end();
  }),
);

moneyRouter.get(
  "/net-worth",
  wrap(async (req, res) => {
    const userId = uid(req);
    const [accounts, txns, holdings, loans] = await Promise.all([
      prisma.account.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
      // Money set aside in goals is still yours.
      prisma.transaction.findMany({ where: { userId, ...notGoal }, select: { accountId: true, date: true, amountPaise: true } }),
      prisma.holding.findMany({ where: { userId }, select: { currentValuePaise: true } }),
      prisma.loan.findMany({ where: { userId } }),
    ]);
    const summary = buildNetWorth(accounts, txns, holdings.reduce((s, h) => s + h.currentValuePaise, 0), new Date());
    const today = new Date().toISOString().slice(0, 10);
    const loansPaise = loans.reduce((s, l) => s + loanView(l, today).outstandingPaise, 0);
    res.json({ ...summary, loansPaise, liabilitiesPaise: summary.liabilitiesPaise + loansPaise, netWorthPaise: summary.netWorthPaise - loansPaise });
  }),
);

// ---------- Rules: "if the text contains X, use category Y" ----------
moneyRouter.get(
  "/rules",
  wrap(async (req, res) => {
    res.json(await prisma.rule.findMany({ where: { userId: uid(req) }, orderBy: [{ priority: "desc" }, { id: "asc" }] }));
  }),
);

moneyRouter.post(
  "/rules",
  wrap(async (req, res) => {
    const userId = uid(req);
    const data = parseBody(ruleInputSchema, req.body);
    const cat = await prisma.category.findFirst({ where: { id: data.categoryId, userId } });
    if (!cat) throw new HttpError(400, "Unknown category");
    const match = data.match.trim();
    const rule = await prisma.rule.create({ data: { userId, match, categoryId: cat.id, priority: data.priority ?? 0 } });
    // Apply to what is already imported, but only to rows still waiting for a category.
    const applied = await prisma.transaction.updateMany({
      where: {
        userId,
        categoryId: null,
        OR: [{ description: { contains: match, mode: "insensitive" } }, { merchant: { contains: match, mode: "insensitive" } }],
      },
      data: { categoryId: cat.id, needsReview: false },
    });
    res.status(201).json({ rule, applied: applied.count });
  }),
);

moneyRouter.delete(
  "/rules/:id",
  wrap(async (req, res) => {
    const r = await prisma.rule.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
    if (!r.count) throw new HttpError(404, "Rule not found");
    res.status(204).end();
  }),
);

// ---------- Accounts ----------
moneyRouter.get(
  "/accounts",
  wrap(async (req, res) => {
    const accounts = await prisma.account.findMany({ where: { userId: uid(req) }, orderBy: { createdAt: "asc" } });
    const latest = await prisma.transaction.groupBy({ by: ["accountId"], where: { userId: uid(req) }, _max: { date: true } });
    const byAcc = new Map(latest.map((l) => [l.accountId, l._max.date]));
    res.json(accounts.map((a) => ({ ...a, lastTransactionDate: byAcc.get(a.id) ? ymd(byAcc.get(a.id)!) : null })));
  }),
);

moneyRouter.post(
  "/accounts",
  wrap(async (req, res) => {
    const data = parseBody(accountSchema, req.body);
    res.status(201).json(await prisma.account.create({ data: { ...data, userId: uid(req) } }));
  }),
);

moneyRouter.delete(
  "/accounts/:id",
  wrap(async (req, res) => {
    await ownedAccount(uid(req), req.params.id);
    await prisma.account.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  }),
);

// ---------- CSV import ----------
async function buildImport(userId: string, input: { accountId: string; csv: string; mapping: Parameters<typeof applyMapping>[1] }) {
  await ownedAccount(userId, input.accountId);
  const parsed = parseCsvText(input.csv);
  if (!parsed.records.length) throw new HttpError(400, "No transactions found. Choose a CSV file with a header row and at least one transaction.");
  const { date, description, amount, debit, credit } = input.mapping;
  const missing = [date, description, amount, debit, credit].find((column) => column && !parsed.headers.includes(column));
  if (missing) throw new HttpError(400, `This file has no column called "${missing}". Go back and pick your columns again.`);
  const { rows, errors } = applyMapping(parsed.records, input.mapping);
  const hashed = withDedupeHashes(input.accountId, rows);
  const existing = await prisma.transaction.findMany({
    where: { accountId: input.accountId, dedupeHash: { in: hashed.map((r) => r.dedupeHash) } },
    select: { dedupeHash: true },
  });
  const existingSet = new Set(existing.map((e) => e.dedupeHash));
  const [rules, memory, cats] = await Promise.all([
    prisma.rule.findMany({ where: { userId } }),
    prisma.merchantMemory.findMany({ where: { userId } }),
    prisma.category.findMany({ where: { userId }, select: { id: true, name: true } }),
  ]);
  const idByName = new Map(cats.map((c) => [c.name, c.id]));
  const memMap = new Map(memory.map((m) => [m.merchant, m.categoryId]));
  const enriched = hashed.map((r) => ({
    ...r,
    duplicate: existingSet.has(r.dedupeHash),
    suggestion: suggestCategory(r, rules, memMap, idByName),
  })).map((r) => ({ ...r, categoryId: r.suggestion.categoryId }));
  return { parsed, enriched, errors };
}

moneyRouter.post(
  "/imports/preview",
  wrap(async (req, res) => {
    const input = parseBody(importPreviewSchema, req.body);
    const { parsed, enriched, errors } = await buildImport(uid(req), input);
    const preview: ImportPreview = {
      headers: parsed.headers,
      rows: enriched.slice(0, 50).map((r) => ({
        date: r.date,
        description: r.description,
        amountPaise: r.amountPaise,
        duplicate: r.duplicate,
        suggestedCategoryId: r.categoryId,
      })),
      total: enriched.length,
      duplicates: enriched.filter((r) => r.duplicate).length,
      errors: errors.slice(0, 20),
    };
    res.json(preview);
  }),
);

moneyRouter.post(
  "/imports/commit",
  wrap(async (req, res) => {
    const userId = uid(req);
    const input = parseBody(importCommitSchema, req.body);
    const { enriched } = await buildImport(userId, input);
    const fresh = enriched.filter((r) => !r.duplicate);
    const imp = await prisma.import.create({ data: { userId, accountId: input.accountId, rowCount: fresh.length } });
    if (fresh.length) {
      await prisma.transaction.createMany({
        data: fresh.map((r) => ({
          userId,
          accountId: input.accountId,
          importId: imp.id,
          date: new Date(`${r.date}T00:00:00Z`),
          description: r.description,
          merchant: r.merchant,
          amountPaise: r.amountPaise,
          categoryId: r.categoryId,
          needsReview: needsReviewFor(r.suggestion),
          categorySource: r.suggestion.source,
          confidence: r.suggestion.source ? r.suggestion.confidence : null,
          dedupeHash: r.dedupeHash,
        })),
        skipDuplicates: true,
      });
    }
    if (input.bankName) {
      await prisma.mappingTemplate.upsert({
        where: { userId_bankName: { userId, bankName: input.bankName } },
        update: { mapping: input.mapping },
        create: { userId, bankName: input.bankName, mapping: input.mapping },
      });
    }
    res.status(201).json({ imported: fresh.length, skippedDuplicates: enriched.length - fresh.length });
  }),
);

moneyRouter.get(
  "/mapping-templates",
  wrap(async (req, res) => {
    res.json(await prisma.mappingTemplate.findMany({ where: { userId: uid(req) }, orderBy: { bankName: "asc" } }));
  }),
);

// ---------- Budgets ----------
async function spendByCategoryMonth(userId: string, months: string[]) {
  const first = months.slice().sort()[0];
  const [fy, fm] = first.split("-").map(Number);
  const txns = await prisma.transaction.findMany({
    where: { userId, amountPaise: { lt: 0 }, categoryId: { not: null }, date: { gte: new Date(Date.UTC(fy, fm - 1, 1)) }, ...notGoal },
    select: { categoryId: true, date: true, amountPaise: true },
  });
  const map = new Map<string, number>();
  for (const t of txns) {
    const key = `${t.categoryId}|${monthOf(t.date)}`;
    map.set(key, (map.get(key) ?? 0) - t.amountPaise);
  }
  return map;
}

moneyRouter.get(
  "/budgets",
  wrap(async (req, res) => {
    const userId = uid(req);
    const month = (req.query.month as string) || monthOf(new Date());
    if (!isRealMonth(month)) throw new HttpError(400, "month must be YYYY-MM");
    const [budgets, spend] = await Promise.all([prisma.budget.findMany({ where: { userId, month } }), spendByCategoryMonth(userId, [month])]);
    res.json(budgets.map((b) => ({ categoryId: b.categoryId, month, limitPaise: b.limitPaise, spentPaise: spend.get(`${b.categoryId}|${month}`) ?? 0 })));
  }),
);

moneyRouter.put(
  "/budgets",
  wrap(async (req, res) => {
    const userId = uid(req);
    const b = parseBody(budgetUpsertSchema, req.body);
    const cat = await prisma.category.findFirst({ where: { id: b.categoryId, userId } });
    if (!cat) throw new HttpError(400, "Unknown category");
    const [user, month] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { monthlyBudgetPaise: true } }),
      prisma.budget.findMany({ where: { userId, month: b.month } }),
    ]);
    const others = month.filter((x) => x.categoryId !== b.categoryId).reduce((sum, x) => sum + x.limitPaise, 0);
    const current = month.find((x) => x.categoryId === b.categoryId)?.limitPaise ?? null;
    const problem = categoryLimitProblem(user?.monthlyBudgetPaise ?? null, others, b.limitPaise, current);
    if (problem) throw new HttpError(400, problem);
    const saved = await prisma.budget.upsert({
      where: { userId_categoryId_month: { userId, categoryId: b.categoryId, month: b.month } },
      update: { limitPaise: b.limitPaise },
      create: { userId, ...b },
    });
    res.json(saved);
  }),
);

moneyRouter.delete(
  "/budgets/:categoryId",
  wrap(async (req, res) => {
    const month = String(req.query.month ?? "");
    if (!isRealMonth(month)) throw new HttpError(400, "month must be YYYY-MM");
    await prisma.budget.deleteMany({ where: { userId: uid(req), categoryId: String(req.params.categoryId), month } });
    res.json({ ok: true });
  }),
);

/** Auto-budget: median spend per category over the previous 3 full months. */
moneyRouter.get(
  "/budgets/suggest",
  wrap(async (req, res) => {
    const userId = uid(req);
    const month = (req.query.month as string) || monthOf(new Date());
    if (!isRealMonth(month)) throw new HttpError(400, "month must be YYYY-MM");
    const months = previousMonths(month, 3);
    const spend = await spendByCategoryMonth(userId, months);
    const rows = [...spend].map(([k, spentPaise]) => {
      const [categoryId, m] = k.split("|");
      return { categoryId, month: m, spentPaise };
    });
    res.json([...suggestBudgets(rows, months)].map(([categoryId, limitPaise]) => ({ categoryId, month, limitPaise })));
  }),
);

// ---------- Subscriptions ----------
moneyRouter.get(
  "/subscriptions",
  wrap(async (req, res) => {
    const userId = uid(req);
    const since = new Date();
    since.setUTCFullYear(since.getUTCFullYear() - 3);
    const txns = await prisma.transaction.findMany({
      where: { userId, amountPaise: { lt: 0 }, date: { gte: since } },
      select: { date: true, merchant: true, amountPaise: true },
    });
    res.json(detectSubscriptions(txns.map((t) => ({ ...t, date: ymd(t.date) }))));
  }),
);

// ---------- Export (your data is yours) ----------
moneyRouter.get(
  "/export",
  wrap(async (req, res) => {
    const userId = uid(req);
    const [accounts, categories, transactions, budgets, holdings, subscriptions, goals, ious, challenges, user] = await Promise.all([
      prisma.account.findMany({ where: { userId } }),
      prisma.category.findMany({ where: { userId } }),
      prisma.transaction.findMany({ where: { userId }, orderBy: { date: "asc" } }),
      prisma.budget.findMany({ where: { userId } }),
      prisma.holding.findMany({ where: { userId } }),
      prisma.subscription.findMany({ where: { userId, source: "MANUAL" } }),
      prisma.goal.findMany({ where: { userId }, include: { contributions: true } }),
      prisma.iou.findMany({ where: { userId } }),
      prisma.challenge.findMany({ where: { userId } }),
      prisma.user.findUnique({ where: { id: userId }, select: { monthlyBudgetPaise: true } }),
    ]);
    res.setHeader("Content-Disposition", 'attachment; filename="finance-export.json"');
    res.json({ exportedAt: new Date().toISOString(), accounts, categories, transactions: transactions.map((t) => ({ ...t, date: ymd(t.date) })), budgets, holdings, subscriptions, goals, ious, challenges, monthlyBudgetPaise: user?.monthlyBudgetPaise ?? null });
  }),
);
