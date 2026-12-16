// The API, running inside the app. Takes the same requests the web app would send over the network.
import { authRouter } from "../../../api/src/routes/auth";
import { moneyRouter } from "../../../api/src/routes/money";
import { subscriptionsRouter } from "../../../api/src/routes/subscriptions";
import { categoriesRouter } from "../../../api/src/routes/categories";
import { analyticsRouter } from "../../../api/src/routes/analytics";
import { challengesRouter, goalsRouter, iousRouter, overallBudgetRouter } from "../../../api/src/routes/planning";
import { recurringRouter, transactionsRouter } from "../../../api/src/routes/transactions";
import { backupRouter } from "../../../api/src/routes/backup";
import { loansRouter } from "../../../api/src/routes/loans";
import { COOKIE, errorHandler } from "../../../api/src/middleware/common";
import { split, type RouterInstance } from "./express";
import { ready } from "./prisma";

// Same order as apps/api/src/app.ts.
const mounts = (
  [
    ["/auth", authRouter],
    ["/subscriptions", subscriptionsRouter],
    ["/categories", categoriesRouter],
    ["/backup", backupRouter],
    ["/analytics", analyticsRouter],
    ["/goals", goalsRouter],
    ["/challenges", challengesRouter],
    ["/ious", iousRouter],
    ["/overall-budget", overallBudgetRouter],
    ["/transactions", transactionsRouter],
    ["/recurring", recurringRouter],
    ["/loans", loansRouter],
    ["", moneyRouter],
  ] as unknown as [string, RouterInstance][]
).map(([base, router]) => ({ base: split(base), router }));

// Who is signed in. The screen side saves it between launches (see main.ts).
let session: string | undefined;
export const getSession = () => session;
export const setSession = (value: string | undefined) => {
  session = value;
};

function run(method: string, url: URL, body: unknown): Promise<Response> {
  return new Promise((resolve) => {
    const query: Record<string, string | string[]> = {};
    for (const key of new Set(url.searchParams.keys())) {
      const all = url.searchParams.getAll(key);
      query[key] = all.length > 1 ? all : all[0]!;
    }
    const req = { method, body, query, params: {}, headers: {}, cookies: session ? { [COOKIE]: session } : {} };
    let status = 200;
    const res = {
      status(code: number) {
        status = code;
        return res;
      },
      json(data: unknown) {
        resolve(new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } }));
        return res;
      },
      end() {
        resolve(new Response(null, { status }));
        return res;
      },
      cookie(_name: string, value: string) {
        session = value;
        return res;
      },
      clearCookie() {
        session = undefined;
        return res;
      },
      setHeader() {
        return res;
      },
    };
    const fail = (err: unknown) => (errorHandler as unknown as (e: unknown, q: unknown, s: unknown, n: () => void) => void)(err, req, res, () => {});

    const parts = split(url.pathname).slice(1); // drop "api"
    let index = 0;
    const next = (err?: unknown) => {
      if (err) return fail(err);
      const mount = mounts[index++];
      if (!mount) return void res.status(404).json({ error: "Not found" });
      if (!mount.base.every((p, i) => parts[i] === p)) return next();
      mount.router.handle(req, res, parts.slice(mount.base.length), next);
    };
    next();
  });
}

// One request at a time: the in-app database has a single connection. Something you just saved goes
// ahead of any screen loading that is still waiting its turn.
const waiting: { urgent: boolean; start: () => Promise<void> }[] = [];
let busy = false;

async function work() {
  if (busy) return;
  busy = true;
  while (waiting.length) {
    const next = Math.max(0, waiting.findIndex((job) => job.urgent));
    await waiting.splice(next, 1)[0]!.start();
  }
  busy = false;
}

export function handle(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input), "http://device");
  const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  const method = (init.method ?? "GET").toUpperCase();
  // The repeating-payments check is a POST that runs on every visit, so it waits like a read.
  const urgent = method !== "GET" && !url.pathname.endsWith("/recurring/run");
  return new Promise<Response>((resolve, reject) => {
    waiting.push({
      urgent,
      start: () => ready.then(() => run(method, url, body)).then(resolve, reject),
    });
    void work();
  });
}
