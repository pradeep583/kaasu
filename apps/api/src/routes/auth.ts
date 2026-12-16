import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { DEFAULT_CATEGORIES, loginSchema, otpRequestSchema, otpResetSchema, otpVerifySchema, passwordChangeSchema, passwordResetSchema, recoveryCodeSchema, registerSchema } from "@fin/shared";
import { prisma } from "../db/prisma";
import { COOKIE, HttpError, parseBody, requireAuth, signSession, uid, wantsToken, wrap } from "../middleware/common";
import { config } from "../config";
import { checkCode, sendCode } from "../services/otp";
import { mailConfigured } from "../services/mailer";

export const authRouter = Router();

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false });

const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.isProd,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

authRouter.post(
  "/register",
  limiter,
  wrap(async (req, res) => {
    const { email, password, name } = parseBody(registerSchema, req.body);
    const normalized = email.toLowerCase();
    if (await prisma.user.findUnique({ where: { email: normalized } })) throw new HttpError(409, "Email already registered");
    const user = await prisma.user.create({
      data: {
        email: normalized,
        name: name ?? null,
        passwordHash: await bcrypt.hash(password, 12),
        categories: { create: DEFAULT_CATEGORIES.map((c) => ({ name: c.name, icon: c.icon, isIncome: c.isIncome ?? false })) },
      },
    });
    const session = signSession(user.id);
    res.cookie(COOKIE, session, cookieOpts);
    res.status(201).json({ id: user.id, email: user.email, name: user.name, ...(wantsToken(req) ? { token: session } : {}) });
  }),
);

authRouter.post(
  "/login",
  limiter,
  wrap(async (req, res) => {
    const { email, password } = parseBody(loginSchema, req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    // Same error for unknown email and wrong password.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, "Invalid email or password");
    const session = signSession(user.id);
    res.cookie(COOKIE, session, cookieOpts);
    res.json({ id: user.id, email: user.email, name: user.name, ...(wantsToken(req) ? { token: session } : {}) });
  }),
);

// No look-alike characters (0/O, 1/I), since people copy this by hand.
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newRecoveryCode = () =>
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (n, i) => (i && i % 4 === 0 ? "-" : "") + CODE_LETTERS[n % CODE_LETTERS.length]).join("");
/** Dashes, spaces and lower case don't matter when typing it back. */
const plainCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

async function checkPassword(userId: string, password: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(401, "Not signed in");
  // 400, not 401: a typo here must not sign the person out.
  if (!(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(400, "That isn't your current password");
  return user;
}

authRouter.post(
  "/password",
  limiter,
  requireAuth,
  wrap(async (req, res) => {
    const b = parseBody(passwordChangeSchema, req.body);
    const user = await checkPassword(uid(req), b.currentPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(b.newPassword, 12) } });
    res.json({ ok: true });
  }),
);

/** Makes a new recovery code, replacing any earlier one. Only its hash is stored, so it is shown once. */
authRouter.post(
  "/recovery-code",
  limiter,
  requireAuth,
  wrap(async (req, res) => {
    const user = await checkPassword(uid(req), parseBody(recoveryCodeSchema, req.body).password);
    const code = newRecoveryCode();
    await prisma.user.update({ where: { id: user.id }, data: { recoveryHash: await bcrypt.hash(plainCode(code), 10) } });
    res.json({ code });
  }),
);

authRouter.post(
  "/reset",
  limiter,
  wrap(async (req, res) => {
    const b = parseBody(passwordResetSchema, req.body);
    const user = await prisma.user.findUnique({ where: { email: b.email.toLowerCase() } });
    if (!user?.recoveryHash || !(await bcrypt.compare(plainCode(b.code), user.recoveryHash))) throw new HttpError(400, "That email and recovery code don't match");
    // A code works once.
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(b.newPassword, 12), recoveryHash: null } });
    const session = signSession(user.id);
    res.cookie(COOKIE, session, cookieOpts);
    res.json({ id: user.id, email: user.email, name: user.name, ...(wantsToken(req) ? { token: session } : {}) });
  }),
);

// ---------- Email codes ----------
// Tighter than the general limit: each request can send an email.
const otpLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: "Too many tries. Wait a few minutes." } });

/** Always answers the same, whether or not the email has an account, so it can't be used to find who is registered. */
authRouter.post(
  "/otp/request",
  otpLimiter,
  wrap(async (req, res) => {
    const b = parseBody(otpRequestSchema, req.body);
    if (!mailConfigured() && config.isProd) throw new HttpError(503, "Email isn't set up on this server");
    const email = b.email.toLowerCase();
    if (!(await prisma.user.findUnique({ where: { email } }))) return void res.json({ ok: true });
    await sendCode(email, "reset").catch((e) => { console.error("email code not sent:", (e as Error).message); });
    res.json({ ok: true });
  }),
);

/** Email a code to the signed-in account's own address, to confirm it is theirs. */
authRouter.post(
  "/otp/send-verify",
  otpLimiter,
  requireAuth,
  wrap(async (req, res) => {
    if (!mailConfigured() && config.isProd) throw new HttpError(503, "Email isn't set up on this server");
    const user = await prisma.user.findUnique({ where: { id: uid(req) } });
    if (!user) throw new HttpError(401, "Not signed in");
    if (!(await sendCode(user.email, "verify").catch((e) => { console.error("email code not sent:", (e as Error).message); return true; }))) {
      throw new HttpError(429, "Too many codes asked for. Try again in an hour.");
    }
    res.json({ ok: true });
  }),
);

authRouter.post(
  "/otp/reset",
  otpLimiter,
  wrap(async (req, res) => {
    const b = parseBody(otpResetSchema, req.body);
    const email = b.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!(await checkCode(email, "reset", b.code)) || !user) throw new HttpError(400, "That code is wrong or has expired");
    // Receiving the code proves the inbox is theirs; any old recovery code stops working too.
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(b.newPassword, 12), recoveryHash: null, emailVerifiedAt: user.emailVerifiedAt ?? new Date() } });
    const session = signSession(user.id);
    res.cookie(COOKIE, session, cookieOpts);
    res.json({ id: user.id, email: user.email, name: user.name, ...(wantsToken(req) ? { token: session } : {}) });
  }),
);

authRouter.post(
  "/otp/verify",
  otpLimiter,
  requireAuth,
  wrap(async (req, res) => {
    const b = parseBody(otpVerifySchema, req.body);
    const user = await prisma.user.findUnique({ where: { id: uid(req) } });
    if (!user) throw new HttpError(401, "Not signed in");
    if (!(await checkCode(user.email, "verify", b.code))) throw new HttpError(400, "That code is wrong or has expired");
    await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    res.json({ ok: true });
  }),
);

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE);
  res.json({ ok: true });
});

authRouter.get(
  "/me",
  requireAuth,
  wrap(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: uid(req) } });
    if (!user) throw new HttpError(401, "Not signed in");
    res.json({ id: user.id, email: user.email, name: user.name, hasRecoveryCode: Boolean(user.recoveryHash), emailVerified: Boolean(user.emailVerifiedAt) });
  }),
);

/** "Delete everything": all your money data goes; the account, password and this sign-in stay. */
authRouter.delete(
  "/data",
  requireAuth,
  wrap(async (req, res) => {
    if (req.body?.confirm !== "DELETE") throw new HttpError(400, "Type DELETE to confirm");
    const userId = uid(req);
    const where = { userId };
    await prisma.$transaction(async (tx) => {
      // What points at accounts and categories goes first.
      await tx.transaction.deleteMany({ where });
      await tx.recurringTransaction.deleteMany({ where });
      await tx.import.deleteMany({ where });
      await tx.mappingTemplate.deleteMany({ where });
      await tx.rule.deleteMany({ where });
      await tx.merchantMemory.deleteMany({ where });
      await tx.budget.deleteMany({ where });
      await tx.subscription.deleteMany({ where });
      await tx.loan.deleteMany({ where });
      await tx.holding.deleteMany({ where });
      await tx.goal.deleteMany({ where });
      await tx.iou.deleteMany({ where });
      await tx.challenge.deleteMany({ where });
      await tx.account.deleteMany({ where });
      await tx.category.deleteMany({ where });
      // Back to how a new account starts.
      await tx.category.createMany({ data: DEFAULT_CATEGORIES.map((c) => ({ userId, name: c.name, icon: c.icon, isIncome: c.isIncome ?? false })) });
      await tx.user.update({ where: { id: userId }, data: { monthlyBudgetPaise: null } });
    });
    res.json({ ok: true });
  }),
);

/** Permanently delete the account and all of its data (cascades). */
authRouter.delete(
  "/me",
  requireAuth,
  wrap(async (req, res) => {
    await prisma.user.delete({ where: { id: uid(req) } });
    res.clearCookie(COOKIE);
    res.json({ ok: true });
  }),
);
