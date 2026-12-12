# MyWallet

A personal finance tracker that installs to your phone's home screen, runs fully offline, and keeps
every rupee on-device (IndexedDB via Dexie). No account, no backend, no cloud.

**What it does**: log expenses by category with tags and notes · monthly income, remaining balance
and savings rate · spend-by-category donut and a 6-month trend · overall and per-category budgets
with 80%/100% warnings · recurring bills that log themselves (including periods missed while the
app was closed) · JSON backup + CSV export, and restore from a backup file.

See [`docs/development-plan.md`](docs/development-plan.md) for architecture, decisions and the
build history.

## Get it onto your phone

### Android — install the APK (simplest)

```bash
npm run apk
```

Copy the resulting `release/MyWallet-<date>.apk` to your phone (WhatsApp, Google Drive, USB — it's
a ~4 MB file) and open it. Android asks once whether to allow installs from that source. Needs
Android 7.0+. Full details, toolchain and signing notes: [`docs/android-apk.md`](docs/android-apk.md).

### iPhone, or Android without the APK — install the PWA from a host

Chrome and Safari both refuse to install a PWA served over a self-signed certificate, so the
`npm run dev` LAN address **cannot** be installed to a home screen. You need a real HTTPS URL:

1. `npm run build`
2. Upload the `dist/` folder to any static host — [Netlify Drop](https://app.netlify.com/drop)
   needs no account, or use Vercel, GitHub Pages, Cloudflare Pages.
3. Open that https URL on the phone, then **Settings → Install on your phone** in the app: a
   one-tap Install button on Android, or Share → Add to Home Screen on iPhone.
4. Launch it from the home-screen icon and turn on airplane mode to confirm it works offline.

### Just to try it on a phone without installing

`npm run dev` and open the printed **Network** URL on your phone (same Wi-Fi), tapping through the
certificate warning. Everything works except installing to the home screen.

## Back up your data

There is no cloud copy. If the phone is lost or the browser's site data is cleared, **an exported
backup file is the only way back.** In Settings → Backup & restore:

- **Export full backup (JSON)** — everything: expenses, categories, income, budgets, recurring
  rules. This is the file that can restore the app. Keep a copy somewhere off the device.
- **Export expenses (CSV)** — opens cleanly in Excel or Sheets for your own analysis. It is *not* a
  restorable backup.
- **Restore from backup** — replaces all current data with a backup file. It validates the file
  first and refuses anything malformed, so a bad file can't damage what you already have.

Settings shows how long it's been since your last export.

## Scripts

- `npm run dev` — dev server with HMR (add `SKIP_MKCERT=1` for plain HTTP if you only want quick UI
  iteration; note that disables service-worker/install testing)
- `npm run build` — type-check + production build, and generates the service worker
- `npm run preview` — serve the production build locally for a final install/offline check
- `npm run lint` — oxlint

## Notes

- **Recurring bills need the app opened.** With no server, nothing can log them while the app is
  closed; opening it catches up everything that fell due and shows a summary. iOS also can't send
  push reminders to a closed PWA, so the app doesn't pretend to.
- Amounts are stored as integer paise, so no floating-point rounding drift.
- Currency is Indian Rupees (`en-IN`), set in `src/lib/currency.ts`.
