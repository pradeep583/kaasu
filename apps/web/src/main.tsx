import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app/App";
import { AuthProvider } from "./lib/auth";
import { ThemeProvider } from "./themes/ThemeProvider";
import { ToastProvider } from "./components/Toast";
import { PrivacyProvider } from "./lib/privacy";
import "@fontsource/ibm-plex-sans/latin-300.css";
import "@fontsource/ibm-plex-sans/latin-ext-300.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-ext-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-ext-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-ext-600.css";
import "@fontsource/bricolage-grotesque/latin-300.css";
import "@fontsource/bricolage-grotesque/latin-ext-300.css";
import "@fontsource/bricolage-grotesque/latin-500.css";
import "@fontsource/bricolage-grotesque/latin-ext-500.css";
import "@fontsource/bricolage-grotesque/latin-700.css";
import "@fontsource/bricolage-grotesque/latin-ext-700.css";
import { isNativeApp } from "./lib/native";
import { startMotion } from "./lib/motion";
import { MotionRoot } from "./lib/MotionRoot";
import { startSegSlide } from "./lib/segSlide";
import { DialogHost } from "./components/Dialog";
import "./styles.css";
import "./features/subscriptions/subscriptions.css";
import "./features/categories/categories.css";
import "./features/transactions/transactions.css";
import "./features/analytics/analytics.css";
import "./features/goals/goals.css";
import "./surfaces.css";
import "./mobile.css";
import "./floating.css";
import "./themes/glass.css";
import "./polish.css";
import "./fx.css";
import { startFx } from "./lib/fx";
import { startFormCheck } from "./lib/formCheck";

// Offline shell + installability. Production builds only, so dev hot reload is never cached.
// The installed Android app ships its own files, so it needs no service worker.
if (import.meta.env.PROD && "serviceWorker" in navigator && !isNativeApp()) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("/sw.js"));
}

startMotion();
startSegSlide();
startFx();
startFormCheck();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionRoot>
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <PrivacyProvider>
            <ToastProvider>
              <App />
              <DialogHost />
            </ToastProvider>
          </PrivacyProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
    </MotionRoot>
  </React.StrictMode>,
);
