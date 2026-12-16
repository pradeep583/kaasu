import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { config } from "./config";
import { authRouter } from "./routes/auth";
import { moneyRouter } from "./routes/money";
import { subscriptionsRouter } from "./routes/subscriptions";
import { categoriesRouter } from "./routes/categories";
import { analyticsRouter } from "./routes/analytics";
import { challengesRouter, goalsRouter, iousRouter, overallBudgetRouter } from "./routes/planning";
import { recurringRouter, transactionsRouter } from "./routes/transactions";
import { backupRouter } from "./routes/backup";
import { loansRouter } from "./routes/loans";
import { apiLimiter, heavyLimiter } from "./middleware/limits";
import { errorHandler, requireAuth } from "./middleware/common";

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(cookieParser());
  app.use("/api", apiLimiter);
  app.use(["/api/backup/restore", "/api/imports"], heavyLimiter);
  // Backup files are bigger than anything else we accept, so only signed-in users get the higher limit.
  app.use("/api/backup", requireAuth, express.json({ limit: "30mb" }));
  app.use(express.json({ limit: "6mb" }));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRouter);
  app.use("/api/subscriptions", subscriptionsRouter);
  app.use("/api/categories", categoriesRouter);
  app.use("/api/backup", backupRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/goals", goalsRouter);
  app.use("/api/challenges", challengesRouter);
  app.use("/api/ious", iousRouter);
  app.use("/api/overall-budget", overallBudgetRouter);
  app.use("/api/transactions", transactionsRouter);
  app.use("/api/recurring", recurringRouter);
  app.use("/api/loans", loansRouter);
  app.use("/api", moneyRouter);

  app.use((_req, res) => res.status(404).json({ error: "Not found" }));
  app.use(errorHandler);
  return app;
}
