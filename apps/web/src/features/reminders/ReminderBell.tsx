import { isNativeApp, nativePlugins } from "../../lib/native";
import { upcomingNotifications } from "./schedule";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bell } from "lucide-react";
import type { IouOverview, SubscriptionOverview } from "@fin/shared";
import { useApi } from "../../lib/api";
import { localToday } from "../../lib/format";
import { BottomSheet } from "../../components/BottomSheet";
import { dueReminders, type Reminder } from "./reminders";
import { allowed, deliver, ON, wanted } from "./deliver";
import { runBudgetAlerts } from "./budgetAlerts";

const SENT = "ledgerly.notified";

/** Replace whatever Android has queued with the current list, so edits and payments are reflected. */
async function schedulePhone(items: ReturnType<typeof upcomingNotifications>) {
  const phone = nativePlugins()?.LocalNotifications;
  if (!phone) return;
  const pending = await phone.getPending();
  if (pending.notifications.length) await phone.cancel({ notifications: pending.notifications });
  if (!wanted() || !items.length) return;
  await phone.schedule({ notifications: items.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at.toISOString(), allowWhileIdle: true } })) });
}

/** One notification per reminder per day, so reopening the app doesn't nag. */
async function notify(reminders: Reminder[], today: string) {
  let sent: { day: string; ids: string[] } = { day: today, ids: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(SENT) ?? "null");
    if (saved?.day === today) sent = saved;
  } catch {
    /* start fresh */
  }
  const fresh = reminders.filter((r) => !sent.ids.includes(r.id));
  if (!fresh.length) return;
  localStorage.setItem(SENT, JSON.stringify({ day: today, ids: [...sent.ids, ...fresh.map((r) => r.id)] }));
  // The notification can show on a lock screen, so it carries no amounts.
  const title = fresh.length === 1 ? fresh[0]!.title : `${fresh.length} payments need attention`;
  await deliver(title, fresh.length === 1 ? "Open Kaasu for details." : fresh.map((r) => r.title).join("\n"), "ledgerly-bills");
}

export function ReminderBell() {
  const today = localToday();
  const { pathname } = useLocation();
  const subs = useApi<SubscriptionOverview>(`/subscriptions/overview?today=${today}`);
  const ious = useApi<IouOverview>("/ious");
  const [open, setOpen] = useState(false);
  const list = subs.data && ious.data ? dueReminders(subs.data.items, ious.data.items, today) : [];
  const key = list.map((r) => r.id).join("|");

  // Refresh after moving around the app, since bills get paid and edited there.
  const reloadSubs = subs.reload;
  const reloadIous = ious.reload;
  useEffect(() => {
    void reloadSubs();
    void reloadIous();
  }, [pathname, reloadSubs, reloadIous]);

  useEffect(() => {
    if (!isNativeApp() || !subs.data || !ious.data) return;
    void schedulePhone(upcomingNotifications(subs.data.items, ious.data.items, new Date())).catch(() => {});
  }, [subs.data, ious.data]);

  // Bumped when something is saved or notifications are switched on, so alerts are looked at again.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let t = 0;
    const again = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => setTick((n) => n + 1), 600);
    };
    window.addEventListener("ledgerly:changed", again);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("ledgerly:changed", again);
    };
  }, []);

  useEffect(() => {
    void allowed().then(async (ok) => {
      if (!ok) return;
      if (key) await notify(list, today);
      await runBudgetAlerts(today);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  return (
    <>
      <button className="icon-btn" onClick={() => setOpen(true)} aria-label={list.length ? `Reminders, ${list.length} due` : "Reminders, nothing due"} title="Reminders">
        <Bell size={18} aria-hidden />
        {list.length > 0 && <span className="badge" aria-hidden>{list.length}</span>}
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Reminders">
        {list.length ? (
          <ul className="reminder-list">
            {list.map((r) => (
              <li key={r.id}>
                <Link to={r.link} onClick={() => setOpen(false)}>
                  <span className={r.daysUntil < 0 ? "neg" : ""}>{r.title}</span>
                  <b>{r.detail}</b>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing due. Set “Remind me” on a subscription, or a pay-back date on money you've lent or borrowed.</p>
        )}
      </BottomSheet>
    </>
  );
}

export function NotificationSettings() {
  const phone = nativePlugins()?.LocalNotifications;
  const supported = Boolean(phone) || typeof Notification !== "undefined";
  const [on, setOn] = useState(wanted);
  const [error, setError] = useState<string | null>(null);
  const blocked = phone ? "Notifications are turned off for Kaasu. Allow them in your phone's Settings, under Apps." : "Your browser is blocking notifications for this site. Allow them in the browser's site settings.";

  // Switched on here but since refused in the phone's settings: say so.
  useEffect(() => {
    if (wanted()) void allowed().then((ok) => !ok && setError(blocked));
  }, [blocked]);

  async function toggle() {
    setError(null);
    if (on) {
      localStorage.setItem(ON, "off");
      void schedulePhone([]).catch(() => {});
      return setOn(false);
    }
    const permission = phone ? (await phone.requestPermissions()).display : await Notification.requestPermission();
    if (permission !== "granted") return setError(blocked);
    localStorage.setItem(ON, "on");
    setOn(true);
    window.dispatchEvent(new Event("ledgerly:changed"));
  }

  return (
    <section className="card stack">
      <h2>Notifications</h2>
      <p className="muted">Bills that are due, and budgets that reach 80% or 100%. Due bills always show under the bell at the top. {phone ? "Your phone can also notify you at 9am, even when Kaasu is closed." : "You can also get a notification when you open Kaasu. Nothing is sent while the app is closed."}</p>
      {supported ? (
        <label className="check-row">
          <input type="checkbox" checked={on} onChange={() => void toggle()} />
          <span>Show notifications on this device</span>
        </label>
      ) : (
        <p className="muted">This browser doesn't support notifications.</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
