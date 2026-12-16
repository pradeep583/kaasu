# Testing Ledgerly, including on a phone

Run every command in PowerShell from the `finance-app` folder.

## 1. Regression test (did anything break?)

Run after every change. All should pass.

```powershell
npm run typecheck
```
```powershell
npm test -w @fin/api
```
```powershell
npm test -w @fin/web
```

## 2. Open the app on your phone

The app (`npm run dev`) must already be running.

### Android with a USB cable (best: everything works)
1. On the phone: Settings → About phone → tap **Build number** 7 times. Then Developer options → turn on **USB debugging**.
2. Plug the phone into the computer and accept the prompt on the phone.
3. In Chrome on the computer open `chrome://inspect/#devices`.
4. Click **Port forwarding**, add port `5173` → `localhost:5173`, tick **Enable port forwarding**.
5. On the phone's Chrome open `http://localhost:5173`.

Back on the computer, **inspect** under the phone's tab shows its console and lets you record performance.

### Any phone over Wi-Fi (quick, but app lock, notifications and "install app" don't work)
1. Phone and computer on the same home Wi-Fi. In a second PowerShell window:
```powershell
npm run dev -w @fin/web -- --host --port 5174
```
2. Open the **Network** address it prints (like `http://192.168.1.5:5174`) on the phone.
3. If Windows asks about the firewall, allow **private** networks only.
4. Press Ctrl+C when done: while it runs, others on your Wi-Fi can reach the sign-in page.

## 3. Responsiveness (does it fit?)

Without a phone: in Chrome press F12, then Ctrl+Shift+M, and try widths **360, 375, 412 and 768**.

On every page check:
- [ ] Nothing scrolls sideways
- [ ] The bottom bar doesn't cover the last button or row
- [ ] Buttons are easy to hit with a thumb
- [ ] With the keyboard open, you can still reach Save
- [ ] Dropdowns open from the bottom and are fully visible
- [ ] It still works rotated sideways, in dark mode, and with the phone's font size set to large

## 4. Stress test (does it hold up?)

```powershell
node scripts/stress.mjs
```
It makes a temporary account, sends 200 requests (20 at once), prints the timings and deletes the account.

Good: every response is `200` and "slowest 5%" is under about 500 ms. On the development machine: typical 68 ms,
slowest 5% 115 ms.

To see the rate limit work (300 requests a minute), run this. Some responses should be `429`. It then waits up to a
minute before cleaning up.
```powershell
$env:REQUESTS=400; node scripts/stress.mjs; Remove-Item Env:REQUESTS
```
Wait a minute between runs.

By hand: import a CSV with a few thousand rows, then scroll and search the Transactions page on the phone.

## 5. Speed on a phone

The development server is much slower than the real thing, so measure a built copy:
```powershell
npm run build
```
```powershell
npm exec -w @fin/web -- vite preview --port 4173
```
Open `http://localhost:4173` in Chrome, press F12 → **Lighthouse** → Mobile → Analyze. Aim for 80+ in Performance and
90+ in Accessibility.

If an older phone still feels slow: Settings → **Make Glass yours** → drag **Glass blur** to off, or pick the Standard theme.

## 6. Usability test (can people use it?)

Ask 3 to 5 people who haven't seen the app. Use the demo data, not real bank statements. Give one task at a time and
**don't help**; ask them to say what they're thinking.

| # | Task | Done well if |
|---|------|--------------|
| 1 | "You spent ₹250 on tea. Record it." | under 30 seconds |
| 2 | "How much did you spend on food this month?" | finds it without help |
| 3 | "Set a monthly limit for shopping." | under 1 minute |
| 4 | "Stop other people seeing your amounts." | finds the eye button or Settings |
| 5 | "Change the app's color." | under 1 minute |
| 6 | "You want to save ₹20,000 for a trip. Set that up." | under 1 minute |

For each, note: finished or not, time taken, where they hesitated, and what they said. Anything two people trip on is
worth fixing first.

## If something fails
Write down the phone model, the page, what you tapped and what happened, and take a screenshot.
