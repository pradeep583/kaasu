/** Helpers for when the app is running inside the installed Android app. */
interface ListenerHandle {
  remove: () => Promise<void> | void;
}

interface Bridge {
  isNativePlatform?: () => boolean;
  Plugins?: {
    App?: {
      addListener(
        event: "backButton",
        cb: (info: { canGoBack: boolean }) => void,
      ): Promise<ListenerHandle> | ListenerHandle;
      exitApp(): Promise<void>;
      getLaunchUrl?: () => Promise<{ url?: string } | undefined | null>;
      minimizeApp?: () => Promise<void>;
    };
    Haptics?: {
      impact(o: { style: "LIGHT" | "MEDIUM" }): Promise<void>;
      notification(o: { type: "SUCCESS" | "WARNING" }): Promise<void>;
      selectionStart(): Promise<void>;
      selectionChanged(): Promise<void>;
      selectionEnd(): Promise<void>;
    };
    SystemBars?: { setStyle(o: { style: "DARK" | "LIGHT" }): Promise<void> };
    LocalNotifications?: {
      checkPermissions(): Promise<{ display: string }>;
      requestPermissions(): Promise<{ display: string }>;
      getPending(): Promise<{ notifications: { id: number }[] }>;
      cancel(o: { notifications: { id: number }[] }): Promise<void>;
      schedule(o: { notifications: { id: number; title: string; body: string; schedule?: { at: string; allowWhileIdle: boolean } }[] }): Promise<unknown>;
    };
    NativeBiometric?: {
      isAvailable(o: { useFallback: boolean }): Promise<{ isAvailable: boolean }>;
      /** Resolves when the phone has verified the person; rejects if they cancel or fail. */
      verifyIdentity(o: { title: string; subtitle?: string; negativeButtonText: string; maxAttempts: number }): Promise<unknown>;
    };
    Filesystem?: { writeFile(o: { path: string; data: string; directory: "CACHE"; encoding?: "utf8" }): Promise<{ uri: string }> };
    Share?: { share(o: { title: string; files: string[] }): Promise<unknown> };
  };
}

const bridge = () => (globalThis as { Capacitor?: Bridge }).Capacitor;

export const isNativeApp = () => bridge()?.isNativePlatform?.() === true;

export const nativePlugins = () => (isNativeApp() ? bridge()?.Plugins : undefined);

/** Keep the clock and battery icons readable on the current theme. "DARK" means a dark background. */
export function setSystemBars(mode: "light" | "dark") {
  void nativePlugins()?.SystemBars?.setStyle({ style: mode === "dark" ? "DARK" : "LIGHT" }).catch(() => {});
}

/** LIFO stack of active dismissible overlays (sheets, command palette, dialogs). */
const backHandlers: Array<() => void> = [];

/** Register a dismissible overlay so the Android back button closes it before navigating back. */
export function pushBackHandler(onDismiss: () => void): () => void {
  backHandlers.push(onDismiss);
  return () => {
    const idx = backHandlers.lastIndexOf(onDismiss);
    if (idx !== -1) backHandlers.splice(idx, 1);
  };
}

/**
 * Listen for the Android hardware back button via Capacitor's App plugin.
 * Order: 1) close top open sheet/palette/modal, 2) navigate back in app history, 3) minimize/exit at root.
 */
export function registerBackButtonHandler(onNavigateBack: () => boolean): () => void {
  const App = bridge()?.Plugins?.App;
  if (!App) return () => {};

  let disposed = false;
  let handle: ListenerHandle | undefined;

  const listener = App.addListener("backButton", () => {
    const topDismiss = backHandlers[backHandlers.length - 1];
    if (topDismiss) {
      topDismiss();
      return;
    }
    if (onNavigateBack()) return;
    if (App.minimizeApp) void App.minimizeApp().catch(() => App.exitApp());
    else void App.exitApp();
  });

  if (listener && typeof (listener as Promise<ListenerHandle>).then === "function") {
    void (listener as Promise<ListenerHandle>).then((h) => {
      if (disposed) void h.remove();
      else handle = h;
    });
  } else {
    handle = listener as ListenerHandle;
  }

  return () => {
    disposed = true;
    void handle?.remove();
  };
}

let launchHandled = false;

/** Opened from a home-screen shortcut (kaasu://add or kaasu://search), whether the app was closed or already running. */
export function onShortcut(run: (name: "add" | "search") => void): () => void {
  const App = nativePlugins()?.App;
  if (!App) return () => {};
  const open = (url?: string) => {
    const name = url?.startsWith("kaasu://") ? url.slice("kaasu://".length).split("/")[0] : "";
    if (name === "add" || name === "search") run(name);
  };
  if (!launchHandled) {
    launchHandled = true;
    void App.getLaunchUrl?.().then((r) => open(r?.url)).catch(() => {});
  }
  const listen = App.addListener as unknown as (event: "appUrlOpen", cb: (e: { url: string }) => void) => Promise<ListenerHandle> | ListenerHandle;
  const handle = Promise.resolve(listen.call(App, "appUrlOpen", (e) => open(e.url)));
  return () => void handle.then((h) => h.remove());
}

/** Write the file, then let the person choose where it goes (Drive, WhatsApp, Files…). */
export async function shareFile(filename: string, content: string, encoding: "utf8" | "base64" = "utf8") {
  const { Filesystem, Share } = bridge()?.Plugins ?? {};
  if (!Filesystem || !Share) return;
  const { uri } = await Filesystem.writeFile({ path: filename, data: content, directory: "CACHE", ...(encoding === "utf8" && { encoding }) });
  await Share.share({ title: filename, files: [uri] }).catch(() => {}); // closing the share sheet is not an error
}
