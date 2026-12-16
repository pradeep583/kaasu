import { randomUUID } from "node:crypto";
import { Router } from "express";
import {
  MAX_PAISE, TOO_BIG, challengeInputSchema, contributionSchema, goalCreateSchema, goalUpdateSchema, iouCreateSchema, overallBudgetSchema,
  settleSchema, splitInputSchema, type ChallengeOverview, type GoalOverview, type IouOverview, type IouView,
} from "@fin/shared";
import { prisma } from "../db/prisma";
import { HttpError, parseBody, requireAuth, uid, wrap } from "../middleware/common";
import { challengeView, emergencyInfo, essentialMonthly, goalView, streaks, type GoalRow } from "../services/goals";
import { categoryId, hasAccount, linkedRow } from "../services/links";
import { overallLimitProblem } from "../services/budgets";
import { personBalances, splitToIous } from "../services/splits";
import { loadAnalyticsData } from "./analytics";

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const todayOf = (q: unknown) => (typeof q === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : ymd(new Date()));
const authed = () => {
  const r = Router();
  r.use(requireAuth);
  return r;
};

// ---------- Savings goals and emergency fund ----------
export const goalsRouter = authed();

async function ownGoal(userId: string, id: string) {
  const g = await prisma.goal.findFirst({ where: { id, userId } });
  if (!g) throw new HttpError(404, "Goal not found");
  return g;
}

goalsRouter.get(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const [goals, { txns, categories }] = await Promise.all([
      prisma.goal.findMany({ where: { userId }, include: { contributions: true }, orderBy: { createdAt: "asc" } }),
      loadAnalyticsData(userId),
    ]);
    const rows: GoalRow[] = goals.map((g) => ({ id: g.id, kind: g.kind, name: g.name, icon: g.icon, targetPaise: g.targetPaise, savedPaise: g.savedPaise, deadline: g.deadline ? ymd(g.deadline) : null, coverMonths: g.coverMonths }));
    const contributions = goals.flatMap((g) => g.contributions.map((c) => ({ goalId: g.id, amountPaise: c.amountPaise, date: ymd(c.date) })));
    const body: GoalOverview = { goals: rows.map((g) => goalView(g, contributions, today)), emergency: emergencyInfo(rows, essentialMonthly(txns, categories, today)) };
    res.json(body);
  }),
);

goalsRouter.post(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const b = parseBody(goalCreateSchema, req.body);
    if (b.kind === "EMERGENCY" && (await prisma.goal.count({ where: { userId, kind: "EMERGENCY" } }))) throw new HttpError(409, "You already have an emergency fund");
    const g = await prisma.goal.create({
      data: { userId, kind: b.kind, name: b.name, icon: b.icon, targetPaise: b.targetPaise, savedPaise: b.savedPaise, coverMonths: b.coverMonths ?? null, deadline: b.deadline ? asDate(b.deadline) : null },
    });
    res.status(201).json({ id: g.id });
  }),
);

goalsRouter.patch(
  "/:id",
  wrap(async (req, res) => {
    const g = await ownGoal(uid(req), req.params.id!);
    const { deadline, ...b } = parseBody(goalUpdateSchema, req.body);
    const row = await prisma.goal.update({ where: { id: g.id }, data: { ...b, ...(deadline !== undefined && { deadline: deadline ? asDate(deadline) : null }) } });
    if (row.name !== g.name) {
      const linked = { userId: g.userId, sourceType: "GOAL", sourceId: g.id };
      await prisma.transaction.updateMany({ where: { ...linked, amountPaise: { lt: 0 } }, data: { description: `Saved for ${row.name}`, merchant: `Saved for ${row.name}` } });
      await prisma.transaction.updateMany({ where: { ...linked, amountPaise: { gt: 0 } }, data: { description: `Taken out of ${row.name}`, merchant: `Taken out of ${row.name}` } });
    }
    res.json({ id: g.id });
  }),
);

goalsRouter.post(
  "/:id/contribute",
  wrap(async (req, res) => {
    const g = await ownGoal(uid(req), req.params.id!);
    const b = parseBody(contributionSchema, req.body);
    const userId = uid(req);
    if (b.accountId && !(await hasAccount(userId, b.accountId))) throw new HttpError(400, "Unknown account");
    const transfers = await categoryId(userId, "Transfers");
    const saved = await prisma.$transaction(async (tx) => {
      const updated = await tx.goal.update({ where: { id: g.id }, data: { savedPaise: { increment: b.amountPaise } } });
      // Throwing here rolls the increment back.
      if (updated.savedPaise < 0) throw new HttpError(400, "You can't take out more than is saved");
      if (updated.savedPaise > MAX_PAISE) throw new HttpError(400, TOO_BIG);
      const date = b.date ?? todayOf(req.query.today);
      const c = await tx.goalContribution.create({ data: { goalId: g.id, amountPaise: b.amountPaise, date: asDate(date) } });
      if (b.accountId) {
        const description = b.amountPaise > 0 ? `Saved for ${g.name}` : `Taken out of ${g.name}`;
        const t = await tx.transaction.create({ data: linkedRow({ userId, accountId: b.accountId, date, description, amountPaise: -b.amountPaise, categoryId: transfers, sourceType: "GOAL", sourceId: g.id, key: `goal-${c.id}` }) });
        await tx.goalContribution.update({ where: { id: c.id }, data: { transactionId: t.id } });
      }
      return updated;
    });
    res.status(201).json({ savedPaise: saved.savedPaise, reached: saved.savedPaise >= saved.targetPaise && g.savedPaise < g.targetPaise });
  }),
);

goalsRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const g = await ownGoal(uid(req), req.params.id!);
    // The money goes back to the accounts it was set aside from.
    await prisma.$transaction(async (tx) => {
      await tx.transaction.deleteMany({ where: { userId: g.userId, sourceType: "GOAL", sourceId: g.id } });
      await tx.goal.delete({ where: { id: g.id } });
    });
    res.status(204).end();
  }),
);

// ---------- No-spend challenge and streaks ----------
export const challengesRouter = authed();

challengesRouter.get(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const [latest, { txns, categories }] = await Promise.all([
      prisma.challenge.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } }),
      loadAnalyticsData(userId),
    ]);
    const body: ChallengeOverview = {
      streak: streaks(txns, categories, today),
      challenge: latest ? challengeView({ id: latest.id, startDate: ymd(latest.startDate), days: latest.days }, txns, categories, today) : null,
    };
    res.json(body);
  }),
);

challengesRouter.post(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const b = parseBody(challengeInputSchema, req.body);
    const c = await prisma.challenge.create({ data: { userId, days: b.days, startDate: asDate(b.startDate ?? todayOf(req.query.today)) } });
    res.status(201).json({ id: c.id });
  }),
);

challengesRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const { count } = await prisma.challenge.deleteMany({ where: { id: req.params.id!, userId: uid(req) } });
    if (!count) throw new HttpError(404, "Challenge not found");
    res.status(204).end();
  }),
);

// ---------- Splits and IOUs ----------
export const iousRouter = authed();

async function ownIou(userId: string, id: string) {
  const i = await prisma.iou.findFirst({ where: { id, userId } });
  if (!i) throw new HttpError(404, "Not found");
  return i;
}

iousRouter.get(
  "/",
  wrap(async (req, res) => {
    const rows = await prisma.iou.findMany({ where: { userId: uid(req) }, orderBy: { createdAt: "desc" } });
    const items: IouView[] = rows.map((i) => ({
      id: i.id, counterparty: i.counterparty, direction: i.direction, amountPaise: i.amountPaise, settledPaise: i.settledPaise, note: i.note,
      dueDate: i.dueDate ? ymd(i.dueDate) : null, settledAt: i.settledAt?.toISOString() ?? null, createdAt: i.createdAt.toISOString(), fromSplit: Boolean(i.splitId),
    }));
    const people = personBalances(items);
    const open = (d: IouView["direction"]) => items.filter((i) => i.direction === d).reduce((s, i) => s + i.amountPaise - i.settledPaise, 0);
    const body: IouOverview = { items, people, owedToMePaise: open("OWED_TO_ME"), iOwePaise: open("I_OWE") };
    res.json(body);
  }),
);

iousRouter.post(
  "/",
  wrap(async (req, res) => {
    const b = parseBody(iouCreateSchema, req.body);
    const i = await prisma.iou.create({
      data: { userId: uid(req), counterparty: b.counterparty, direction: b.direction, amountPaise: b.amountPaise, note: b.note ?? null, dueDate: b.dueDate ? asDate(b.dueDate) : null },
    });
    res.status(201).json({ id: i.id });
  }),
);

iousRouter.post(
  "/split",
  wrap(async (req, res) => {
    const userId = uid(req);
    const rows = splitToIous(parseBody(splitInputSchema, req.body));
    if (!rows.length) throw new HttpError(400, "Nobody owes anything with those shares");
    const splitId = randomUUID();
    await prisma.iou.createMany({ data: rows.map((r) => ({ ...r, userId, splitId })) });
    res.status(201).json({ created: rows.length });
  }),
);

/** Mark everything open with one person as settled. */
iousRouter.post(
  "/settle-person",
  wrap(async (req, res) => {
    const userId = uid(req);
    const name = typeof req.body?.counterparty === "string" ? req.body.counterparty : "";
    const rows = await prisma.iou.findMany({ where: { userId, settledAt: null, counterparty: { equals: name, mode: "insensitive" } } });
    if (!rows.length) throw new HttpError(404, "Nothing open with that person");
    const now = new Date();
    await prisma.$transaction(rows.map((r) => prisma.iou.update({ where: { id: r.id }, data: { settledPaise: r.amountPaise, settledAt: now } })));
    res.json({ settled: rows.length });
  }),
);

iousRouter.post(
  "/:id/settle",
  wrap(async (req, res) => {
    const i = await ownIou(uid(req), req.params.id!);
    const open = i.amountPaise - i.settledPaise;
    const amount = parseBody(settleSchema, req.body).amountPaise ?? open;
    if (open <= 0) throw new HttpError(400, "Already settled");
    if (amount > open) throw new HttpError(400, "That's more than is still owed");
    await prisma.iou.update({ where: { id: i.id }, data: { settledPaise: i.settledPaise + amount, settledAt: amount === open ? new Date() : null } });
    res.json({ remainingPaise: open - amount });
  }),
);

iousRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const i = await ownIou(uid(req), req.params.id!);
    await prisma.iou.delete({ where: { id: i.id } });
    res.status(204).end();
  }),
);

// ---------- Overall monthly budget ----------
export const overallBudgetRouter = authed();

overallBudgetRouter.get(
  "/",
  wrap(async (req, res) => {
    const u = await prisma.user.findUnique({ where: { id: uid(req) }, select: { monthlyBudgetPaise: true } });
    res.json({ limitPaise: u?.monthlyBudgetPaise ?? null });
  }),
);

overallBudgetRouter.put(
  "/",
  wrap(async (req, res) => {
    const { limitPaise } = parseBody(overallBudgetSchema, req.body);
    const userId = uid(req);
    const [user, rows] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { monthlyBudgetPaise: true } }),
      prisma.budget.findMany({ where: { userId, month: { gte: ymd(new Date()).slice(0, 7) } } }),
    ]);
    // The fullest month from now on; months already past don't hold you back.
    const byMonth = new Map<string, number>();
    for (const b of rows) byMonth.set(b.month, (byMonth.get(b.month) ?? 0) + b.limitPaise);
    const problem = overallLimitProblem(limitPaise, Math.max(0, ...byMonth.values()), user?.monthlyBudgetPaise ?? null);
    if (problem) throw new HttpError(400, problem);
    await prisma.user.update({ where: { id: userId }, data: { monthlyBudgetPaise: limitPaise } });
    res.json({ limitPaise });
  }),
);
