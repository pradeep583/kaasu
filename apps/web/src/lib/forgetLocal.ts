import { nativePlugins } from "./native";
import { clearCache } from "./useCachedApi";
import { cache } from "./api";

/** What this device remembers about your data (not your settings or app lock). */
const DATA_KEYS = ["ledgerly.notified", "ledgerly.budget-alerts", "ledgerly.lastAccount", "ledgerly.celebrated"];

export async function forgetLocalData() {
  cache.forget();
  clearCache();
  try {
    Object.keys(localStorage).filter((k) => DATA_KEYS.some((d) => k.startsWith(d))).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage unavailable */
  }
  // Reminders Android is still holding are for things that no longer exist.
  const phone = nativePlugins()?.LocalNotifications;
  const pending = await phone?.getPending().catch(() => null);
  if (phone && pending?.notifications.length) await phone.cancel({ notifications: pending.notifications }).catch(() => {});
}
