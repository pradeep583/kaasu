import { Router } from "express";
import { DEFAULT_CATEGORIES, categoryInputSchema, categoryPatchSchema } from "@fin/shared";
import { prisma } from "../db/prisma";
import { HttpError, parseBody, requireAuth, uid, wrap } from "../middleware/common";

export const categoriesRouter = Router();
categoriesRouter.use(requireAuth);

/** Accounts made before a default existed get it on the next load. Adds only what is missing; never edits or removes. */
export async function ensureDefaultCategories(userId: string) {
  const have = new Set((await prisma.category.findMany({ where: { userId }, select: { name: true } })).map((c) => c.name));
  const missing = DEFAULT_CATEGORIES.filter((c) => !have.has(c.name));
  if (missing.length) {
    await prisma.category.createMany({
      data: missing.map((c) => ({ userId, name: c.name, icon: c.icon, isIncome: c.isIncome ?? false })),
      skipDuplicates: true,
    });
  }
}

function conflict(e: unknown, name: string): never {
  if ((e as { code?: string })?.code === "P2002") throw new HttpError(409, `You already have a category called ${name}`);
  throw e;
}

categoriesRouter.get(
  "/",
  wrap(async (req, res) => {
    const userId = uid(req);
    await ensureDefaultCategories(userId);
    res.json(await prisma.category.findMany({ where: { userId }, orderBy: { name: "asc" } }));
  }),
);

categoriesRouter.post(
  "/",
  wrap(async (req, res) => {
    const b = parseBody(categoryInputSchema, req.body);
    try {
      res.status(201).json(await prisma.category.create({ data: { userId: uid(req), name: b.name, icon: b.icon, color: b.color ?? null, isIncome: b.isIncome, isCustom: true } }));
    } catch (e) {
      conflict(e, b.name);
    }
  }),
);

/** Built-in categories can be hidden or recolored. Their name and icon stay fixed so reports and rules keep meaning. */
categoriesRouter.patch(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const existing = await prisma.category.findFirst({ where: { id: String(req.params.id), userId } });
    if (!existing) throw new HttpError(404, "Category not found");
    const b = parseBody(categoryPatchSchema, req.body);
    if (!existing.isCustom && (b.name !== undefined || b.icon !== undefined || b.isIncome !== undefined)) {
      throw new HttpError(400, "Built-in categories can only be hidden or recolored");
    }
    try {
      res.json(await prisma.category.update({ where: { id: existing.id }, data: { ...(b.name !== undefined && { name: b.name }), ...(b.icon !== undefined && { icon: b.icon }), ...(b.color !== undefined && { color: b.color }), ...(b.isIncome !== undefined && { isIncome: b.isIncome }), ...(b.hidden !== undefined && { hidden: b.hidden }) } }));
    } catch (e) {
      conflict(e, b.name ?? existing.name);
    }
  }),
);

/** Only custom categories can be deleted. Their transactions go back to "needs a category". */
categoriesRouter.delete(
  "/:id",
  wrap(async (req, res) => {
    const userId = uid(req);
    const existing = await prisma.category.findFirst({ where: { id: String(req.params.id), userId } });
    if (!existing) throw new HttpError(404, "Category not found");
    if (!existing.isCustom) throw new HttpError(400, "Built-in categories cannot be deleted. Hide it instead.");
    await prisma.$transaction([
      prisma.transaction.updateMany({ where: { userId, categoryId: existing.id }, data: { needsReview: true, categorySource: null, confidence: null } }),
      prisma.category.delete({ where: { id: existing.id } }),
    ]);
    res.status(204).end();
  }),
);
