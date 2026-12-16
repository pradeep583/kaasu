import { RefreshControl, View } from "react-native";
import { ASSET_CLASS_LABELS, type Holding, type InvestmentSummary, type NetWorthSummary, type SubscriptionCandidate } from "@fin/shared";
import { Body, Button, Card, ErrorNote, H2, IconTile, Money, Row, Screen } from "@/components/ui";
import { useApi } from "@/lib/useApi";
import { useSession } from "@/lib/session";
import { useTheme } from "@/constants/theme";

const CLASS_ICON = { EQUITY: "bar-chart-2", MUTUAL_FUND: "pie-chart", FIXED_INCOME: "lock", GOLD: "star", CRYPTO: "hexagon", OTHER: "circle" } as const;
const CLASS_HUE = { EQUITY: 0, MUTUAL_FUND: 1, FIXED_INCOME: 3, GOLD: 3, CRYPTO: 5, OTHER: 7 } as const;

export default function Wealth() {
  const t = useTheme();
  const { user, signOut } = useSession();
  const worth = useApi<NetWorthSummary>("/net-worth");
  const inv = useApi<{ holdings: Holding[]; summary: InvestmentSummary }>("/holdings");
  const subs = useApi<SubscriptionCandidate[]>("/subscriptions");
  const reload = () => void Promise.all([worth.reload(), inv.reload(), subs.reload()]);

  const summary = inv.data?.summary;
  const monthly = (subs.data ?? []).reduce((s, x) => s + x.monthlyCostPaise, 0);

  return (
    <Screen title="Wealth" subtitle="Net worth, investments and recurring bills" refreshControl={<RefreshControl refreshing={worth.loading} onRefresh={reload} tintColor={t.ink2} />}>
      <ErrorNote message={worth.error ?? inv.error} />

      {worth.data ? (
        <Card>
          <Body small muted>Net worth</Body>
          <Money paise={worth.data.netWorthPaise} size={36} />
          {worth.data.accountChangePaise !== null ? (
            <Body small muted style={{ marginTop: 4 }}>
              <Money paise={worth.data.accountChangePaise} signed size={13} /> in bank and cash since last month
            </Body>
          ) : null}
          {worth.data.accounts.map((a) => (
            <Row key={a.id} style={{ justifyContent: "space-between", marginTop: 10 }}>
              <Body>{a.name}</Body>
              <Money paise={a.balancePaise} />
            </Row>
          ))}
        </Card>
      ) : null}

      <Card>
        <H2>Investments</H2>
        {summary && inv.data!.holdings.length > 0 ? (
          <>
            <Money paise={summary.currentValuePaise} size={26} style={{ marginTop: 6 }} />
            <Body small muted>
              <Money paise={summary.gainPaise} signed size={13} />
              {summary.gainPct !== null ? ` (${summary.gainPct > 0 ? "+" : ""}${summary.gainPct}%)` : ""} on put-in amount
            </Body>
            <View style={{ marginTop: 8 }}>
              {inv.data!.holdings.map((h) => (
                <Row key={h.id} style={{ paddingVertical: 9 }}>
                  <IconTile name={CLASS_ICON[h.assetClass]} hue={CLASS_HUE[h.assetClass]} />
                  <View style={{ flex: 1 }}>
                    <Body numberOfLines={1}>{h.name}</Body>
                    <Body small muted>{ASSET_CLASS_LABELS[h.assetClass]}</Body>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Money paise={h.currentValuePaise} />
                    <Money paise={h.currentValuePaise - h.investedPaise} signed size={12} />
                  </View>
                </Row>
              ))}
            </View>
            <Body small muted style={{ marginTop: 6 }}>Values are what you entered, not live prices. Edit them on the web app.</Body>
          </>
        ) : (
          <Body muted style={{ marginTop: 6 }}>No holdings yet. Add them on the web app.</Body>
        )}
      </Card>

      <Card>
        <H2>Recurring bills</H2>
        <Body small muted>About <Money paise={monthly} size={13} /> a month</Body>
        {(subs.data ?? []).slice(0, 6).map((s) => (
          <Row key={s.merchant} style={{ justifyContent: "space-between", paddingVertical: 8 }}>
            <View style={{ flex: 1 }}>
              <Body style={{ textTransform: "capitalize" }}>{s.merchant.toLowerCase()}</Body>
              <Body small muted>{s.cadence.toLowerCase()} · next {s.nextDate}{s.priceChanged ? " · price changed" : ""}</Body>
            </View>
            <Money paise={s.amountPaise} />
          </Row>
        ))}
      </Card>

      <Card>
        <Body small muted>Signed in as {user?.email}</Body>
        <View style={{ marginTop: 12 }}><Button kind="glass" label="Sign out" icon="log-out" onPress={() => void signOut()} /></View>
      </Card>
    </Screen>
  );
}
