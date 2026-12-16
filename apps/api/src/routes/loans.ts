import { Router } from "express";
import { loanInputSchema, loanStatus, monthlyEmi, type LoanInput, type LoanOverview } from "@fin/shared";
import type { Loan } from "@prisma/client";
import { prisma } from "../db/prisma";
import { HttpError, parseBody, requireAuth, uid, wrap } from "../middleware/common";
import { categoryId, dayBefore, hasAccount, linkedRow, postDue, releaseLinked } from "../services/links";

export const loansRouter = Router();
loansRouter.use(requireAuth);

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const todayOf = (q: unknown) => (typeof q === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : ymd(new Date()));

export function loanView(row: Loan, today: string, recorded = 0) {
  const terms = { principalPaise: row.principalPaise, annualRatePct: row.annualRatePct, months: row.months, firstPaymentDate: ymd(row.firstPaymentDate), emiPaise: row.emiPaise };
  const tracked = row.accountId !== null || recorded > 0;
  return { id: row.id, name: row.name, accountId: row.accountId, ...terms, ...loanStatus(terms, today, tracked ? row.assumedPaid + recorded : undefined) };
}

const toData = (b: LoanInput) => ({
  name: b.name,
  principalPaise: b.principalPaise,
  annualRatePct: b.annualRatePct,
  months: b.months,
  firstPaymentDate: new Date(`${b.firstPaymentDate}T00:00:00Z`),
  emiPaise: b.emiPaise ?? monthlyEmi(b.principalPaise, b.annualRatePct, b.months),
});

async function ownLoan(userId: string, id: string) {
  const loan = await prisma.loan.findFirst({ where: { id, userId } });
  if (!loan) throw new HttpError(404, "Loan not found");
  return loan;
}

loansRouter.get(
  "/",
  wrap(async (req, res) => {
    const today = todayOf(req.query.today);
    const rows = await prisma.loan.findMany({ where: { userId: uid(req) }, orderBy: { createdAt: "asc" } });
    const paid = await prisma.transaction.findMany({ where: { userId: uid(req), sourceType: "LOAN", amountPaise: { lt: 0 } }, select: { sourceId: true } });
    const items = rows.map((r) => loanView(r, today, paid.filter((p) => p.sourceId === r.id).length));
    const open = items.filter((i) => i.nextDate);
    const body: LoanOverview = {
      items,
      totals: { outstandingPaise: open.reduce((s, i) => s + i.outstandingPaise, 0), monthlyPaise: open.reduce((s, i) => s + i.emiPaise, 0) },
    };
    res.json(body);
  }),
);

/** Instalments already behind you when recording starts: they are not written again. */
const assumed = (data: ReturnType<typeof toData>, today: string) =>
  loanStatus({ ...data, firstPaymentDate: ymd(data.firstPaymentDate) }, today).paidCount;

async function accountFor(userId: string, id: string | null | undefined) {
  if (!id) return null;
  if (!(await hasAccount(userId, id))) throw new HttpError(400, "Unknown account");
  return id;
}

loansRouter.post(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const b = parseBody(loanInputSchema, req.body);
    const data = toData(b);
    const accountId = await accountFor(userId, b.accountId);
    const loan = await prisma.loan.create({ data: { userId, ...data, accountId, assumedPaid: assumed(data, today), postedThrough: new Date(`${dayBefore(today)}T00:00:00Z`) } });
    if (accountId && b.received) {
      // Dated a month before the first payment, or today if that day hasn't come yet.
      const d = new Date(data.firstPaymentDate);
      d.setUTCMonth(d.getUTCMonth() - 1);
      const date = ymd(d) < today ? ymd(d) : today;
      await prisma.transaction.create({ data: linkedRow({ userId, accountId, date, description: `${loan.name} loan received`, amountPaise: loan.principalPaise, categoryId: await categoryId(userId, "Other Income"), sourceType: "LOAN", sourceId: loan.id, key: `loan-${loan.id}-received` }) });
    }
    await postDue(userId, today);
    res.status(201).json({ id: loan.id });
  }),
);

loansRouter.put(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const today = todayOf(req.query.today);
    const loan = await ownLoan(userId, req.params.id!);
    const b = parseBody(loanInputSchema, req.body);
    const data = toData(b);
    const accountId = b.accountId === undefined ? loan.accountId : await accountFor(userId, b.accountId);
    const starting = accountId !== null && loan.accountId === null;
    await prisma.loan.update({ where: { id: loan.id }, data: { ...data, accountId, ...(starting && { assumedPaid: assumed(data, today), postedThrough: new Date(`${dayBefore(today)}T00:00:00Z`) }) } });

    // Past payments keep their amounts; the name, the account and the amount borrowed follow the loan.
    const linked = { userId, sourceType: "LOAN", sourceId: loan.id };
    const move = accountId ? { accountId } : {};
    await prisma.transaction.updateMany({ where: { ...linked, amountPaise: { lt: 0 } }, data: { ...move, description: `${data.name} EMI`, merchant: `${data.name} EMI` } });
    await prisma.transaction.updateMany({ where: { ...linked, amountPaise: { gt: 0 } }, data: { ...move, amountPaise: data.principalPaise, description: `${data.name} loan received`, merchant: `${data.name} loan received` } });
    await postDue(userId, today);
    res.json({ id: loan.id });
  }),
);

loansRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const loan = await ownLoan(userId, req.params.id!);
    await releaseLinked(userId, "LOAN", loan.id, req.query.txns === "keep");
    await prisma.loan.delete({ where: { id: loan.id } });
    res.json({ ok: true });
  }),
);
