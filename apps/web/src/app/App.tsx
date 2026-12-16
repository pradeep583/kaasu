import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { CoinLoader } from "../components/Coins";
import { Layout } from "./Layout";
import { AuthPage } from "../pages/AuthPage";
import { LockGate } from "../features/security/LockGate";

// Each page is downloaded the first time you open it.
const Investments = lazy(() => import("../pages/Investments").then((m) => ({ default: m.Investments })));
const NetWorth = lazy(() => import("../pages/NetWorth").then((m) => ({ default: m.NetWorth })));
const Dashboard = lazy(() => import("../pages/Dashboard").then((m) => ({ default: m.Dashboard })));
const TransactionsPage = lazy(() => import("../features/transactions/TransactionsPage").then((m) => ({ default: m.TransactionsPage })));
const ImportPage = lazy(() => import("../pages/ImportPage").then((m) => ({ default: m.ImportPage })));
const Budgets = lazy(() => import("../pages/Budgets").then((m) => ({ default: m.Budgets })));
const SubscriptionsPage = lazy(() => import("../features/subscriptions/SubscriptionsPage").then((m) => ({ default: m.SubscriptionsPage })));
const Settings = lazy(() => import("../pages/Settings").then((m) => ({ default: m.Settings })));
const AnalyticsPage = lazy(() => import("../features/analytics/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage })));
const GoalsPage = lazy(() => import("../features/goals/GoalsPage").then((m) => ({ default: m.GoalsPage })));
const LoansPage = lazy(() => import("../features/loans/LoansPage").then((m) => ({ default: m.LoansPage })));
const ReportPage = lazy(() => import("../features/data/ReportPage").then((m) => ({ default: m.ReportPage })));

export function App() {
  const { user, ready } = useAuth();
  if (!ready)
    return (
      <div className="boot">
        <CoinLoader label="Opening your records…" />
      </div>
    );
  if (!user) return <AuthPage />;
  return (
    <LockGate key={user.id}>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="budgets" element={<Budgets />} />
        <Route path="subscriptions" element={<SubscriptionsPage />} />
        <Route path="loans" element={<LoansPage />} />
        <Route path="investments" element={<Investments />} />
        <Route path="net-worth" element={<NetWorth />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="report" element={<ReportPage />} />
        <Route path="settings/:group?" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </LockGate>
  );
}
