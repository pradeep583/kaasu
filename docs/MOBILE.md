# Ledgerly on your phone

There are two ways to get Ledgerly on a phone. Both use the same API and the same account.

| | Installable web app (PWA) | Native app (Expo) |
|---|---|---|
| Where | `apps/web` | `apps/mobile` |
| Install | Add to Home Screen from a browser | APK (Android) via EAS, or Expo Go for testing |
| Needs | An HTTPS address for the web app | An Expo account for the APK build |
| Look | The same glass design as the desktop site | Native tabs; real iOS Liquid Glass on iOS 26 |

## 1. Run the native app while developing

1. Start the API from the repo root: `npm run dev` (API on port 4000).
2. In a second terminal:
   ```powershell
   cd apps\mobile
   npm install
   npx expo start
   ```
3. Open it:
   - **Android emulator:** press `a`. The default server address `http://10.0.2.2:4000` reaches your computer.
   - **Real phone:** install **Expo Go**, scan the QR code, and on the sign-in screen set **Server address** to your computer's address on the same Wi‑Fi, like `http://192.168.1.20:4000`. Find it with `ipconfig`. Windows Firewall may ask to allow Node on private networks: allow it.
4. Sign in with your account (the demo is `demo@example.com` after `npm run db:seed`).

Mobile sign-in uses a token the API returns when the app sends `X-Client: mobile`. The token is kept in the phone's secure storage (Keychain or Keystore). The web app still uses its httpOnly cookie and never receives a token.

## 2. Build an installable Android file (APK)

An APK has to be built by Expo's cloud service, and it needs **your** Expo account, so this is a step only you can do.

```powershell
cd apps\mobile
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android --profile preview
```

- The `preview` profile in `apps/mobile/eas.json` produces an `.apk` (the default Android format, `.aab`, can't be installed directly).
- When the build finishes, EAS prints a link and a QR code. Open the link on the phone and install the APK. Android will ask you to allow installs from your browser.
- Free accounts queue behind paid ones, so a build can take a while.
- iOS needs a paid Apple Developer account for an installable build. Until then, use Expo Go on iOS.

### The server address in a built app

A built app can't use `localhost`. Either:
- run the API on your computer and enter its Wi‑Fi address on the sign-in screen (works only at home on the same network), or
- deploy the API somewhere with **HTTPS** and enter that address. This is the right long-term answer.

The build allows plain `http://` so a home-network server works (`usesCleartextTraffic` in `app.json`). Remove that setting once the API is on HTTPS: sending your sign-in token over plain HTTP on a shared network is not safe.

## 3. Install the web app as an app (PWA)

The web build includes a manifest, icons and a service worker, so browsers offer to install it.

```powershell
npm run build -w @fin/web
```

Host the `apps/web/dist` folder behind HTTPS and proxy `/api` to the API (browsers only allow installing from HTTPS or `localhost`). Then:
- **Android (Chrome):** menu, **Install app** or **Add to Home screen**.
- **iPhone (Safari):** Share, **Add to Home Screen**.
- **Desktop Chrome or Edge:** the install icon in the address bar.

The service worker caches the app shell so it opens offline. It never caches `/api` responses, so financial data is always fresh and never stored by the worker.

## What the mobile app does today

- Sign in with a server address, email and password
- **Home:** spent this month against your plan, money in and out, net worth, items needing a category, upcoming renewals
- **Activity:** search every month, filter to uncategorized, change a category (the API learns the merchant)
- **Budgets:** progress bars with limit-reached and over-limit states
- **Wealth:** net worth with each account, investments with gain and loss, recurring bills, sign out

Importing statements, editing holdings and setting budgets are done on the web app for now.

## Layout of `apps/mobile`

```
src/app/_layout.tsx        session provider + signed-in / signed-out gate (Stack.Protected)
src/app/login.tsx          sign-in
src/app/(tabs)/            Home, Activity, Budgets, Wealth (native tabs)
src/components/ui.tsx      Glass, Aurora, Card, Button (spring press), Money, ProgressBar
src/lib/api.ts             fetch client, secure token storage, server address
src/lib/session.tsx        auth state
metro.config.js            lets the app import ../../packages/shared as @fin/shared
```

`apps/mobile` is deliberately **not** an npm workspace: Expo pins its own React version, and mixing it with the web app's would break one of them. It has its own `node_modules` and imports the shared package by path.
