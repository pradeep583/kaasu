import { RefreshControl, View } from "react-native";
import type { BudgetRow, Category } from "@fin/shared";
import { Body, Card, ErrorNote, IconTile, Money, ProgressBar, Row, Screen } from "@/components/ui";
import { categoryLook } from "@/lib/categories";
import { currentMonth, useApi } from "@/lib/useApi";
import { useTheme } from "@/constants/theme";

export default function Budgets() {
  const t = useTheme();
  const month = currentMonth();
  const budgets = useApi<BudgetRow[]>(`/budgets?month=${month}`);
  const categories = useApi<Category[]>("/categories");
  const rows = [...(budgets.data ?? [])].sort((a, b) => b.spentPaise / (b.limitPaise || 1) - a.spentPaise / (a.limitPaise || 1));

  return (
    <Screen title="Budgets" subtitle="Set limits on the web app. They show up here." refreshControl={<RefreshControl refreshing={budgets.loading} onRefresh={() => void budgets.reload()} tintColor={t.ink2} />}>
      <ErrorNote message={budgets.error} />
      {rows.length === 0 && !budgets.loading ? (
        <Card><Body muted>No budgets for this month yet. On the web app, open Budgets and tap “Suggest from last 3 months”.</Body></Card>
      ) : (
        <Card>
          {rows.map((b, i) => {
            const name = categories.data?.find((c) => c.id === b.categoryId)?.name;
            const look = categoryLook(name);
            const over = b.spentPaise > b.limitPaise;
            const pct = b.limitPaise ? (b.spentPaise / b.limitPaise) * 100 : 0;
            const tone = over ? "stamp" : pct >= 80 ? "amber" : "bank";
            return (
              <View key={b.categoryId} style={{ gap: 8, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: t.rule }}>
                <Row>
                  <IconTile name={look.icon} hue={look.hue} />
                  <Body style={{ flex: 1 }}>{name ?? "…"}</Body>
                  <Body small style={{ color: over ? t.stamp : pct >= 80 ? t.amber : t.ink2, fontWeight: "600" }}>
                    {over ? "Over limit" : pct >= 100 ? "Limit reached" : pct >= 80 ? `${Math.round(pct)}% used` : ""}
                  </Body>
                </Row>
                <ProgressBar pct={pct} tone={tone} />
                <Row style={{ justifyContent: "space-between" }}>
                  <Body small muted>Spent <Money paise={b.spentPaise} size={13} /></Body>
                  <Body small muted>Limit <Money paise={b.limitPaise} size={13} /></Body>
                </Row>
              </View>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
