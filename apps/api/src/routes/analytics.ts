import { Router } from "express";
import { prisma } from "../db/prisma";
import { HttpError, requireAuth, uid, wrap } from "../middleware/common";
import { buildSummary, monthOf, type AnalyticsTxn } from "../services/analytics";
import { buildInsights } from "../services/insights";
import { detectSubscriptions } from "../services/recurring";
import { detectedToItem, mergeItems, rowToItem } from "../services/subscriptions";

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const todayOf = (q: unknown) => (typeof q === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : ymd(new Date()));

export async function loadAnalyticsData(userId: string) {
  const [rows, categories] = await Promise.all([
    prisma.transaction.findMany({ where: { userId }, select: { id: true, date: true, description: true, merchant: true, amountPaise: true, categoryId: true, sourceType: true } }),
    prisma.category.findMany({ where: { userId }, select: { id: true, name: true } }),
  ]);
  const txns: AnalyticsTxn[] = rows.map((t) => ({ ...t, date: ymd(t.date) }));
  return { txns, categories };
}

analyticsRouter.get(
  "/summary",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const month = typeof req.query.month === "string" && req.query.month ? req.query.month : monthOf(today);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError(400, "month must be YYYY-MM");
    const [{ txns, categories }, accounts] = await Promise.all([loadAnalyticsData(userId), prisma.account.findMany({ where: { userId }, select: { openingBalancePaise: true } })]);
    res.json(buildSummary({ txns, categories, month, today, openingBalancePaise: accounts.reduce((s, a) => s + a.openingBalancePaise, 0) }));
  }),
);

analyticsRouter.get(
  "/insights",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const [{ txns, categories }, budgets, subRows, user] = await Promise.all([
      loadAnalyticsData(userId),
      prisma.budget.findMany({ where: { userId, month: monthOf(today) }, select: { categoryId: true, limitPaise: true } }),
      prisma.subscription.findMany({ where: { userId, source: "MANUAL" } }),
      prisma.user.findUnique({ where: { id: userId }, select: { monthlyBudgetPaise: true } }),
    ]);
    const tracked = subRows.map((r) => rowToItem({ ...r, nextDate: ymd(r.nextDate) }, today));
    const detected = detectSubscriptions(txns, today).map((c) => detectedToItem(c, today));
    res.json(buildInsights({ txns, categories, budgets, subscriptions: mergeItems(tracked, detected), today, overallBudgetPaise: user?.monthlyBudgetPaise ?? null }));
  }),
);
