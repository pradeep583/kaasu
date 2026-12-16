import rateLimit from "express-rate-limit";

const minute = 60_000;
const common = { standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === "test" } as const;

/** A generous ceiling for everything: normal use is a few dozen requests a minute, a runaway script is thousands. */
export const apiLimiter = rateLimit({ ...common, windowMs: minute, limit: Number(process.env.RATE_LIMIT_PER_MINUTE) || 300, message: { error: "Too many requests. Wait a minute and try again." } });

/** Imports and restores do a lot of database work, so they get a much lower ceiling. */
export const heavyLimiter = rateLimit({ ...common, windowMs: 15 * minute, limit: 30, message: { error: "Too many imports or restores. Try again in a few minutes." } });
