# Phase 6: Security, data, reminders, motion and speed

## What was added

```
apps/web/src/features/security/    app lock (PIN, fingerprint/face) and its settings
apps/web/src/features/data/        CSV export, printable report, backup and restore
apps/web/src/features/reminders/   bell, reminder rules, notifications
apps/web/src/lib/privacy.tsx       hide amounts
apps/web/src/components/Reveal.tsx reveal on scroll, word-by-word headings
apps/api/src/services/backup.ts    backup format and restore planning (pure, tested)
apps/api/src/routes/backup.ts      GET /backup, POST /backup/restore
```

No database migration.

## Privacy mode
The eye button at the top (or Settings) shows every amount as ₹••••, including amounts inside insight sentences and
chart axes. Amount fields are dotted out until focused. Percentages stay visible. Transaction descriptions are shown as is.

## App lock
- A 4 to 8 digit PIN, stored only as a salted PBKDF2 hash on this device.
- Locks on every fresh load and after 1, 5, 15 or 60 idle minutes.
- Five wrong tries signs you out; so does "Forgot PIN". Getting back in then needs your password.
- Fingerprint or face unlock uses the browser's own prompt (WebAuthn). It needs HTTPS or localhost and a device with a sensor.
- **It is a screen lock, not encryption.** Someone with developer tools on your unlocked computer can get past it.

## Export, backup, restore
- **CSV:** every transaction. Text that a spreadsheet would treat as a formula is neutralised.
- **PDF:** a monthly report page; choose "Save as PDF" in the print dialog.
- **Backup:** one JSON file with everything. It is not encrypted. Passwords are not in it.
- **Restore:** replaces all your data after you type REPLACE. It happens in one database transaction, so a bad file changes
  nothing. Import history (which file each row came from) is not kept.

## Reminders
The bell lists subscriptions inside their "Remind me" window and money owed either way that is due within three days or
late. Optional notifications appear when you open the app, once a day each, without amounts.
**Nothing is sent while the app is closed**; that needs push messaging and a scheduled job on the server.

## Motion
Page fade, staggered cards, word-by-word headings, reveal on scroll on Analytics, count-up, chart draw-in, spring
sheets and toasts, and a light vibration on main actions on phones. All off with "reduce motion". Not built:
shared-element transitions (the app edits in sheets rather than opening detail pages) and animated list reordering.

## Speed
- Pages load when first opened. The first download went from about 555 kB (180 kB gzipped) to 409 kB (135 kB), plus a
  few small shared files and the page you're on.
- Changing a transaction's category shows immediately and rolls back if saving fails.
- Search already waits for a pause in typing; long lists load 40 at a time and skip off-screen work. A windowed
  virtual list was not needed at this size.
