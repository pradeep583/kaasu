import { Router } from "express";
import { subscriptionInputSchema, subscriptionPatchSchema, type SubscriptionItem } from "@fin/shared";
import { prisma } from "../db/prisma";
import { HttpError, parseBody, requireAuth, uid, wrap } from "../middleware/common";
import { detectSubscriptions } from "../services/recurring";
import { hasAccount, notGoal, postDue, releaseLinked } from "../services/links";
import { buildOverview, detectedToItem, nameMatches, rollForward, rowToItem, type SubscriptionRow } from "../services/subscriptions";

export const subscriptionsRouter = Router();
subscriptionsRouter.use(requireAuth);

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const todayOf = (q: unknown) => (typeof q === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : ymd(new Date()));

const toRow = (s: {
  id: string; merchant: string; cadence: string; amountPaise: number; previousAmountPaise: number | null; nextDate: Date; status: string;
  source: string; method: SubscriptionRow["method"]; categoryId: string | null; reminderDays: number | null; notes: string | null;
  logoKey: string | null; domain: string | null;
}): SubscriptionRow => ({ ...s, nextDate: ymd(s.nextDate) });

async function ownedCategory(userId: string, categoryId?: string | null) {
  if (!categoryId) return;
  const c = await prisma.category.findFirst({ where: { id: categoryId, userId } });
  if (!c) throw new HttpError(400, "Unknown category");
}

function conflict(e: unknown, name: string): never {
  if ((e as { code?: string })?.code === "P2002") throw new HttpError(409, `You already track ${name}`);
  throw e;
}

/** Recording starts from the next charge, so turning it on never fills in the past. */
async function startingFrom(userId: string, accountId: string | null | undefined, nextDate: string, cadence: Parameters<typeof rollForward>[1], today: string) {
  if (!accountId) return { accountId: null, nextDate };
  if (!(await hasAccount(userId, accountId))) throw new HttpError(400, "Unknown account");
  return { accountId, nextDate: rollForward(nextDate, cadence, today) };
}

/** Tracked and detected subscriptions together, with totals and cancel suggestions. */
subscriptionsRouter.get(
  "/overview",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const since = new Date();
    since.setUTCFullYear(since.getUTCFullYear() - 3);
    const [rows, txns] = await Promise.all([
      prisma.subscription.findMany({ where: { userId, source: "MANUAL" } }),
      prisma.transaction.findMany({ where: { userId, amountPaise: { lt: 0 }, date: { gte: since }, ...notGoal }, select: { date: true, merchant: true, description: true, amountPaise: true } }),
    ]);
    const tracked = rows.map((r) => rowToItem(toRow(r), today));
    const detected = detectSubscriptions(txns.map((t) => ({ date: ymd(t.date), merchant: t.merchant, amountPaise: t.amountPaise }))).map((c) => detectedToItem(c, today));
    const allTxns = await prisma.transaction.findFirst({ where: { userId }, orderBy: { date: "desc" }, select: { date: true } });

    const lastChargeFor = (i: SubscriptionItem) => {
      let last: string | null = null;
      for (const t of txns) {
        if (!nameMatches(`${t.merchant} ${t.description}`, i.name, i.logoKey)) continue;
        const d = ymd(t.date);
        if (!last || d > last) last = d;
      }
      return last;
    };
    res.json(buildOverview(tracked, detected, { lastChargeFor, dataThrough: allTxns ? ymd(allTxns.date) : null }, today));
  }),
);

subscriptionsRouter.post(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const b = parseBody(subscriptionInputSchema, req.body);
    await ownedCategory(userId, b.categoryId);
    const today = todayOf(req.query.today);
    const link = await startingFrom(userId, b.accountId, b.nextDate, b.cadence, today);
    try {
      const row = await prisma.subscription.create({
        data: {
          userId, merchant: b.name, amountPaise: b.amountPaise, cadence: b.cadence, nextDate: new Date(`${link.nextDate}T00:00:00Z`), accountId: link.accountId,
          status: b.status, source: "MANUAL", method: b.method ?? null, categoryId: b.categoryId ?? null,
          reminderDays: b.reminderDays ?? null, notes: b.notes ?? null, logoKey: b.logoKey ?? null, domain: b.domain ?? null,
        },
      });
      await postDue(userId, today);
      res.status(201).json(rowToItem(toRow(await prisma.subscription.findUniqueOrThrow({ where: { id: row.id } })), today));
    } catch (e) {
      conflict(e, b.name);
    }
  }),
);

subscriptionsRouter.patch(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const id = String(req.params.id);
    const existing = await prisma.subscription.findFirst({ where: { id, userId, source: "MANUAL" } });
    if (!existing) throw new HttpError(404, "Subscription not found");
    const b = parseBody(subscriptionPatchSchema, req.body);
    await ownedCategory(userId, b.categoryId);
    const today = todayOf(req.query.today);
    if (b.accountId && !(await hasAccount(userId, b.accountId))) throw new HttpError(400, "Unknown account");
    // Newly switched on: start from the next charge.
    const starting = b.accountId && !existing.accountId ? await startingFrom(userId, b.accountId, b.nextDate ?? ymd(existing.nextDate), b.cadence ?? existing.cadence, today) : null;
    try {
      const row = await prisma.subscription.update({
        where: { id },
        data: {
          ...(b.name !== undefined && { merchant: b.name }),
          ...(b.amountPaise !== undefined && { amountPaise: b.amountPaise, previousAmountPaise: b.amountPaise !== existing.amountPaise ? existing.amountPaise : existing.previousAmountPaise }),
          ...(b.cadence !== undefined && { cadence: b.cadence }),
          ...(b.nextDate !== undefined && { nextDate: new Date(`${b.nextDate}T00:00:00Z`) }),
          ...(b.status !== undefined && { status: b.status }),
          ...(b.method !== undefined && { method: b.method }),
          ...(b.categoryId !== undefined && { categoryId: b.categoryId }),
          ...(b.reminderDays !== undefined && { reminderDays: b.reminderDays }),
          ...(b.notes !== undefined && { notes: b.notes }),
          ...(b.logoKey !== undefined && { logoKey: b.logoKey }),
          ...(b.domain !== undefined && { domain: b.domain }),
          ...(b.accountId !== undefined && { accountId: b.accountId }),
          ...(starting && { nextDate: new Date(`${starting.nextDate}T00:00:00Z`) }),
        },
      });
      // Past charges keep their amounts; the name, category and account follow the subscription.
      await prisma.transaction.updateMany({
        where: { userId, sourceType: "SUBSCRIPTION", sourceId: id },
        data: { description: row.merchant, merchant: row.merchant, ...(row.categoryId && { categoryId: row.categoryId }), ...(row.accountId && { accountId: row.accountId }) },
      });
      await postDue(userId, today);
      res.json(rowToItem(toRow(await prisma.subscription.findUniqueOrThrow({ where: { id } })), today));
    } catch (e) {
      conflict(e, b.name ?? existing.merchant);
    }
  }),
);

subscriptionsRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const id = String(req.params.id);
    if (!(await prisma.subscription.findFirst({ where: { id, userId, source: "MANUAL" } }))) throw new HttpError(404, "Subscription not found");
    await releaseLinked(userId, "SUBSCRIPTION", id, req.query.txns !== "delete");
    await prisma.subscription.delete({ where: { id } });
    res.status(204).end();
  }),
);
