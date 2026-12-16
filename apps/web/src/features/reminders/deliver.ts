import { nativePlugins } from "../../lib/native";

export const ON = "ledgerly.notify";

/** The "Show notifications" switch. */
export const wanted = () => localStorage.getItem(ON) === "on";

/** Switched on, and the phone or browser still lets us. */
export async function allowed(): Promise<boolean> {
  if (!wanted()) return false;
  const phone = nativePlugins()?.LocalNotifications;
  if (phone) return (await phone.checkPermissions()).display === "granted";
  return typeof Notification !== "undefined" && Notification.permission === "granted";
}

/** Show one now. The same tag replaces the earlier one instead of stacking up. */
export async function deliver(title: string, body: string, tag: string) {
  const phone = nativePlugins()?.LocalNotifications;
  if (phone) {
    let id = 0;
    for (let i = 0; i < tag.length; i++) id = (Math.imul(id, 31) + tag.charCodeAt(i)) | 0;
    await phone.schedule({ notifications: [{ id: (id >>> 1) || 1, title, body }] });
    return;
  }
  const options = { body, tag, icon: "/icon-192.png" };
  try {
    new Notification(title, options);
  } catch {
    // Android only allows notifications through the service worker.
    await navigator.serviceWorker?.getRegistration().then((r) => r?.showNotification(title, options));
  }
}
