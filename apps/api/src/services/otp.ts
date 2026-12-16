// One-time email codes. A code is 6 digits from a secure random source, stored only as a bcrypt hash,
// valid for 10 minutes, usable once, and burned after 5 wrong tries. Asking again replaces the old code
// and is limited per email, so nobody can be flooded with mail.
import bcrypt from "bcryptjs";
import { prisma } from "../db/prisma";
import { sendMail } from "./mailer";

export type Purpose = "reset" | "verify";
export const CODE_MINUTES = 10;
export const MAX_TRIES = 5;
export const MAX_SENDS_PER_HOUR = 3;

const sixDigits = () => {
  // Rejection sampling, so every code is equally likely.
  for (;;) {
    const n = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]!;
    if (n < 4_294_000_000) return String(n % 1_000_000).padStart(6, "0");
  }
};

/** Make and email a code. Returns false when this email has asked too often (nothing is sent). */
export async function sendCode(email: string, purpose: Purpose): Promise<boolean> {
  const recent = await prisma.emailCode.count({ where: { email, purpose, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
  if (recent >= MAX_SENDS_PER_HOUR) return false;
  const code = sixDigits();
  await prisma.emailCode.updateMany({ where: { email, purpose, usedAt: null }, data: { usedAt: new Date() } }); // older codes stop working
  await prisma.emailCode.create({ data: { email, purpose, codeHash: await bcrypt.hash(code, 8), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) } });
  await sendMail({
    to: email,
    subject: purpose === "reset" ? "Your Kaasu password reset code" : "Verify your email for Kaasu",
    text: `Your Kaasu code is ${code}.\n\nIt works for ${CODE_MINUTES} minutes and only once. If you didn't ask for it, ignore this email; your account is safe.`,
  });
  return true;
}

/** True when `code` is the live code for this email. Wrong tries are counted; too many burn the code. */
export async function checkCode(email: string, purpose: Purpose, code: string): Promise<boolean> {
  const row = await prisma.emailCode.findFirst({ where: { email, purpose, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  if (!row || row.attempts >= MAX_TRIES) return false;
  if (await bcrypt.compare(code, row.codeHash)) {
    await prisma.emailCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });
    return true;
  }
  await prisma.emailCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 }, ...(row.attempts + 1 >= MAX_TRIES && { usedAt: new Date() }) } });
  return false;
}
