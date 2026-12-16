# Kaasu on Android

The shareable app is **`finance-app\releases\Kaasu.apk`**. It runs entirely on the phone: no computer, no server,
no internet needed.

## Install
1. Send `Kaasu.apk` to the phone (WhatsApp, Drive, email or USB).
2. Tap it. Android asks to allow installs from that app: allow it, then **Install**. If Play Protect warns about an
   unknown developer, that's expected for a test build.
3. Open Kaasu and tap **Create an account**. The account exists only on that phone.

## Your data
- Each phone has its own data. Nothing is synced between phones, or with the computer version.
- **Uninstalling the app, or "Clear storage", deletes everything.** Use Settings → **Download backup** now and then and
  keep the file in Drive.
- To bring your computer data over: download a backup on the computer, send the file to the phone, and use
  Settings → **Restore a backup**.
- There's no "forgot password": nobody else holds your account.

## What doesn't work in the app
Saving the PDF report (export CSV instead), notifications, and probably fingerprint unlock. Brand logos and the custom
fonts only load when the phone is online.

## Rebuild after changing the app
In the `finance-app` folder:
```powershell
npm run test:phone
```
```powershell
npm run apk
```
The new file replaces `releases\Kaasu.apk`. Installing it over the old one keeps the data. The Android project is in
`apps\phone\android` if you want to open it in Android Studio (run `npm run apk` first, and don't let Studio upgrade
the Android Gradle Plugin).

Keep building on the same computer: Android only updates an app signed with the same key.

## How it works
`apps/web/src/device/` runs the server's own route files inside the app, in a background worker, against PGlite
(Postgres compiled to WebAssembly). So a change to the API reaches the phone app on the next `npm run apk`. A new
database migration is applied automatically when the updated app starts.

This is a debug build for testing, not a Play Store release.

## How the phone app behaves

| Do this | What happens |
|---|---|
| Press and hold the app icon | Shortcuts: Add expense, Search |
| Settings → App lock, then **Use fingerprint or face** | The app asks for your fingerprint when it opens; the PIN still works |
| Tap the search bar | Full-screen search across transactions, pages and actions |
| Tap **Add** | New transaction (or create your first account) |
| Swipe a transaction left | Delete, with Undo |
| Swipe a transaction right | Edit |
| Pull down at the top of a page | Reload it |
| Android Back | Closes the open sheet or search first, then goes back |
| Settings → Bill reminders | Phone notifications at 9am, even when the app is closed. Amounts are never shown in them |

Animations respect the phone's "Remove animations" setting.
