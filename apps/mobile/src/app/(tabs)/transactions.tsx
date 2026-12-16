import { useEffect, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import type { Category, Transaction } from "@fin/shared";
import { Body, Button, Card, ErrorNote, Glass, H2, IconTile, Money, Row, Screen } from "@/components/ui";
import { api } from "@/lib/api";
import { categoryLook } from "@/lib/categories";
import { currentMonth, useApi } from "@/lib/useApi";
import { Spacing, useTheme } from "@/constants/theme";

const PAGE = 60;

export default function Activity() {
  const t = useTheme();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [onlyReview, setOnlyReview] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [picking, setPicking] = useState<Transaction | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);
  useEffect(() => setShown(PAGE), [q, onlyReview]);

  const params = new URLSearchParams(q ? { q } : { month: currentMonth() });
  if (onlyReview) params.set("needsReview", "true");
  const txns = useApi<Transaction[]>(`/transactions?${params}`);
  const categories = useApi<Category[]>("/categories");
  const nameOf = (id: string | null) => categories.data?.find((c) => c.id === id)?.name ?? null;

  async function choose(categoryId: string | null) {
    if (!picking) return;
    setError(null);
    try {
      await api(`/transactions/${picking.id}`, { method: "PATCH", body: { categoryId } });
      setPicking(null);
      void txns.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const list = txns.data ?? [];
  return (
    <Screen title="Activity" subtitle={q ? "Searching every month" : "This month"} refreshControl={<RefreshControl refreshing={txns.loading} onRefresh={() => void txns.reload()} tintColor={t.ink2} />}>
      <Glass radius={999}>
        <Row style={{ paddingHorizontal: 16, gap: 10 }}>
          <Feather name="search" size={16} color={t.ink2} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search all transactions"
            placeholderTextColor={t.ink2}
            accessibilityLabel="Search transactions"
            autoCapitalize="none"
            style={{ flex: 1, color: t.ink, fontSize: 16, paddingVertical: 12 }}
          />
        </Row>
      </Glass>
      <Row>
        <Button kind={onlyReview ? "primary" : "glass"} label="Needs a category" icon="alert-circle" onPress={() => setOnlyReview((v) => !v)} />
      </Row>
      <ErrorNote message={txns.error ?? error} />

      {list.length === 0 && !txns.loading ? (
        <Card><Body muted>{q ? `Nothing matches “${q}”.` : onlyReview ? "Everything this month has a category." : "No transactions this month."}</Body></Card>
      ) : (
        <Card>
          {list.slice(0, shown).map((x, i) => {
            const name = nameOf(x.categoryId);
            const look = categoryLook(name);
            return (
              <Pressable
                key={x.id}
                onPress={() => setPicking(x)}
                accessibilityRole="button"
                accessibilityLabel={`${x.description}, ${name ?? "needs a category"}. Change category`}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingVertical: 11, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: t.rule })}>
                <Row>
                  <IconTile name={look.icon} hue={look.hue} />
                  <View style={{ flex: 1 }}>
                    <Body numberOfLines={1}>{x.description}</Body>
                    <Body small muted>
                      {new Date(`${x.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" })} · {name ?? <Body small style={{ color: t.stamp }}>Needs a category</Body>}
                    </Body>
                  </View>
                  <Money paise={x.amountPaise} signed />
                </Row>
              </Pressable>
            );
          })}
          {list.length > shown ? <View style={{ marginTop: 12 }}><Button kind="glass" label={`Show more (${list.length - shown})`} onPress={() => setShown((n) => n + PAGE)} /></View> : null}
        </Card>
      )}

      <Modal visible={picking !== null} transparent animationType="fade" onRequestClose={() => setPicking(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(8,12,28,0.45)", justifyContent: "flex-end" }} onPress={() => setPicking(null)} accessibilityLabel="Close">
          <Pressable onPress={() => undefined} style={{ maxHeight: "70%" }}>
            <Glass radius={28} style={{ margin: Spacing.two }}>
              <View style={{ padding: Spacing.three, gap: Spacing.two }}>
                <H2>Choose a category</H2>
                <Body small muted numberOfLines={1}>{picking?.description}</Body>
                <ScrollView style={{ maxHeight: 380 }}>
                  {(categories.data ?? []).map((c) => {
                    const look = categoryLook(c.name);
                    const on = c.id === picking?.categoryId;
                    return (
                      <Pressable key={c.id} onPress={() => void choose(c.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingVertical: 9 })}>
                        <Row>
                          <IconTile name={look.icon} hue={look.hue} size={30} />
                          <Body style={{ flex: 1 }}>{c.name}</Body>
                          {on ? <Feather name="check" size={18} color={t.bank} /> : null}
                        </Row>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <Button kind="glass" label="Cancel" onPress={() => setPicking(null)} />
              </View>
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
