// Load test for a local Ledgerly API. Creates a throwaway account, adds sample data,
// fires many reads at once, prints timings, then deletes the account.
//
//   node scripts/stress.mjs                     200 requests, 20 at a time
//   REQUESTS=600 CONCURRENCY=50 node scripts/stress.mjs
const BASE = process.env.BASE ?? "http://localhost:4000";
const REQUESTS = Number(process.env.REQUESTS) || 200;
const CONCURRENCY = Number(process.env.CONCURRENCY) || 20;

if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("This only runs against a server on your own computer.");
  process.exit(1);
}

let token = "";
async function call(path, { method = "GET", body } = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", "x-client": "mobile", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, retryAfter: Number(res.headers.get("retry-after")) || 0, data: await res.json().catch(() => ({})) };
}
async function must(path, opts) {
  const r = await call(path, opts);
  if (r.status >= 300) throw new Error(`${opts?.method ?? "GET"} ${path} -> ${r.status} ${r.data.error ?? ""}`);
  return r.data;
}

const today = new Date().toISOString().slice(0, 10);
const month = today.slice(0, 7);
const PATHS = [`/transactions?month=${month}`, `/analytics/summary?month=${month}&today=${today}`, "/accounts", "/categories", "/subscriptions", `/goals?today=${today}`];

const user = await must("/auth/register", { method: "POST", body: { email: `stress-${Date.now()}@example.com`, password: crypto.randomUUID() } });
token = user.token;

try {
  const account = await must("/accounts", { method: "POST", body: { name: "Stress test", type: "BANK" } });
  for (let i = 0; i < 50; i++) {
    await must("/transactions", { method: "POST", body: { accountId: account.id, type: "DEBIT", amountPaise: 1000 + i, description: `Sample ${i}`, date: today } });
  }

  const times = [];
  const statuses = {};
  let next = 0;
  const started = performance.now();
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < REQUESTS) {
        const path = PATHS[next++ % PATHS.length];
        const t = performance.now();
        const status = await call(path).then((r) => r.status, () => "network error");
        statuses[status] = (statuses[status] ?? 0) + 1;
        if (status === 200) times.push(performance.now() - t);
      }
    }),
  );
  const seconds = (performance.now() - started) / 1000;
  times.sort((a, b) => a - b);
  const at = (p) => (times.length ? `${Math.round(times[Math.min(times.length - 1, Math.floor(times.length * p))])} ms` : "-");

  console.log(`\n${REQUESTS} requests, ${CONCURRENCY} at a time, in ${seconds.toFixed(1)}s`);
  console.log("Responses:", statuses);
  console.log(`Successful: typical ${at(0.5)}, slowest 5% over ${at(0.95)}, worst ${at(1)}`);
  if (statuses[429]) console.log("429 = the rate limit did its job. To measure raw speed, start the API with RATE_LIMIT_PER_MINUTE=100000.");
  if (Object.keys(statuses).some((s) => s === "network error" || Number(s) >= 500)) process.exitCode = 1;
} finally {
  let r = await call("/auth/me", { method: "DELETE" });
  if (r.status === 429) {
    console.log(`Waiting ${r.retryAfter}s for the rate limit before deleting the test account...`);
    await new Promise((done) => setTimeout(done, (r.retryAfter + 1) * 1000));
    r = await call("/auth/me", { method: "DELETE" });
  }
  console.log(r.status === 200 ? "Test account deleted." : `Could not delete the test account (${r.status}).`);
}
