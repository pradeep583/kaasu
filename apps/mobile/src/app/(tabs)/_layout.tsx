import { NativeTabs } from "expo-router/native-tabs";
import { useTheme } from "@/constants/theme";

/** Native tab bar: real Liquid Glass on iOS 26, Material navigation bar on Android. */
export default function TabsLayout() {
  const t = useTheme();
  return (
    <NativeTabs tintColor={t.bank} labelStyle={{ selected: { color: t.bank } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="transactions">
        <NativeTabs.Trigger.Label>Activity</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.bullet.rectangle.fill" md="receipt_long" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="budgets">
        <NativeTabs.Trigger.Label>Budgets</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="chart.pie.fill" md="pie_chart" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="wealth">
        <NativeTabs.Trigger.Label>Wealth</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="building.columns.fill" md="account_balance" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
