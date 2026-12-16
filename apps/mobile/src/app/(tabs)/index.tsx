import { RefreshControl, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import type { BudgetRow, NetWorthSummary, SubscriptionCandidate, Transaction } from "@fin/shared";
import { Body, Card, ErrorNote, H2, Money, ProgressBar, Row, Screen } from "@/components/ui";
import { currentMonth, useApi } from "@/lib/useApi";
import { useTheme } from "@/constants/theme";

const monthTitle = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export default function Home() {
  const t = useTheme();
  const month = currentMonth();
  const txns = useApi<Transaction[]>(`/transactions?month=${month}`);
  const budgets = useApi<BudgetRow[]>(`/budgets?month=${month}`);
  const worth = useApi<NetWorthSummary>("/net-worth");
  const subs = useApi<SubscriptionCandidate[]>("/subscriptions");
  const review = useApi<Transaction[]>("/transactions?needsReview=true");

  const out = (txns.data ?? []).filter((x) => x.amountPaise < 0);
  const spent = out.reduce((s, x) => s - x.amountPaise, 0);
  const income = (txns.data ?? []).filter((x) => x.amountPaise > 0).reduce((s, x) => s + x.amountPaise, 0);
  const plan = (budgets.data ?? []).reduce((s, b) => s + b.limitPaise, 0);
  const pct = plan ? Math.round((spent / plan) * 100) : null;
  const next = [...(subs.data ?? [])].sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 3);
  const loading = txns.loading || worth.loading;
  const reload = () => void Promise.all([txns.reload(), budgets.reload(), worth.reload(), subs.reload(), review.reload()]);

  return (
    <Screen title="Ledgerly" subtitle={monthTitle(month)} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={t.ink2} />}>
      <ErrorNote message={txns.error ?? worth.error} />

      <Card>
        <Body small muted>Spent this month</Body>
        <Money paise={spent} size={40} />
        {pct !== null ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            <ProgressBar pct={Math.min(100, pct)} tone={pct > 100 ? "stamp" : pct >= 80 ? "amber" : "bank"} />
            <Body small muted>{pct}% of your plan</Body>
          </View>
        ) : (
          <Body small muted style={{ marginTop: 6 }}>No budgets set yet. Add them on the web app.</Body>
        )}
        <Row style={{ marginTop: 14, justifyContent: "space-between" }}>
          <View><Body small muted>Money in</Body><Money paise={income} /></View>
          <View><Body small muted>Money out</Body><Money paise={spent} /></View>
          <View><Body small muted>Net</Body><Money paise={income - spent} signed /></View>
        </Row>
      </Card>

      {worth.data ? (
        <Card>
          <Body small muted>Net worth</Body>
          <Money paise={worth.data.netWorthPaise} size={30} />
          <Row style={{ marginTop: 12, justifyContent: "space-between" }}>
            <View><Body small muted>Bank and cash</Body><Money paise={worth.data.assetsPaise - worth.data.investmentsPaise} /></View>
            <View><Body small muted>Investments</Body><Money paise={worth.data.investmentsPaise} /></View>
            <View><Body small muted>You owe</Body><Money paise={worth.data.liabilitiesPaise} /></View>
          </Row>
        </Card>
      ) : null}

      {(review.data?.length ?? 0) > 0 ? (
        <Card>
          <Row>
            <Feather name="alert-circle" size={20} color={t.amber} />
            <Body style={{ flex: 1 }}>{review.data!.length} transactions need a category. Open Activity to sort them.</Body>
          </Row>
        </Card>
      ) : null}

      <Card>
        <H2 style={{ marginBottom: 8 }}>Renewing next</H2>
        {next.length ? (
          next.map((s) => (
            <Row key={s.merchant} style={{ justifyContent: "space-between", paddingVertical: 8 }}>
              <View style={{ flex: 1 }}>
                <Body style={{ textTransform: "capitalize" }}>{s.merchant.toLowerCase()}</Body>
                <Body small muted>{s.nextDate}</Body>
              </View>
              <Money paise={s.amountPaise} />
            </Row>
          ))
        ) : (
          <Body muted>Nothing recurring found yet. Import a few months of statements on the web app.</Body>
        )}
      </Card>
    </Screen>
  );
}
