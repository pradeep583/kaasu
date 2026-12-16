import type { NextFunction, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { ZodError, type ZodType, type output } from "zod";
import { config } from "../config";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

declare module "express-serve-static-core" {
  interface Request {
    userId?: string;
  }
}

export const COOKIE = "fin_session";

export function signSession(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: "7d" });
}

/** The mobile app sends the token as `Authorization: Bearer ...`; the web app uses the httpOnly cookie. */
function tokenFrom(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || undefined;
  return req.cookies?.[COOKIE];
}

/** Mobile clients opt in with `X-Client: mobile` and get the token in the response body (the web never does). */
export const wantsToken = (req: Request) => req.headers["x-client"] === "mobile";

export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = tokenFrom(req);
  if (!token) return next(new HttpError(401, "Not signed in"));
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub: string };
    req.userId = payload.sub;
    next();
  } catch {
    next(new HttpError(401, "Session expired"));
  }
};

/** Parse and validate req.body with a zod schema, throwing a 400 on failure. */
export function parseBody<S extends ZodType>(schema: S, body: unknown): output<S> {
  const r = schema.safeParse(body);
  if (!r.success) throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
  return r.data;
}

/** Wrap async handlers so rejected promises reach the error middleware. */
export const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) return res.status(400).json({ error: err.message });
  // Errors from reading the request body (garbled JSON, too large) are the sender's, not a crash.
  const type = (err as { type?: string })?.type;
  if (type === "entity.parse.failed") return res.status(400).json({ error: "That request couldn't be read" });
  if (type === "entity.too.large") return res.status(413).json({ error: "That file is too big" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
}

export const uid = (req: Request): string => {
  if (!req.userId) throw new HttpError(401, "Not signed in");
  return req.userId;
};
