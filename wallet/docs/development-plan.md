# MyWallet — Development Plan

## Progress

- [x] **Phase 0** — Scaffold + PWA installability skeleton
- [x] **Phase 1** — Core expense CRUD + categories
- [x] **Phase 2** — Dashboard & analytics
- [x] **Phase 3** — Income & savings
- [x] **Phase 4** — Budgets & alerts
- [x] **Phase 5** — Recurring expenses
- [x] **Phase 6** — Export/import backup
- [x] **Phase 7** — Install flow, accessibility & hardening (animation deferred)
- [x] **Phase 8** — Light/dark theme, money accounts, search, quick-add, PIN lock, Android reminders & shortcut
- [x] **Phase 9** — Side (passive) income, fingerprint unlock

## Context

You want a personal expense tracker you can install and use directly on your phone, with no server, no account, and no cloud dependency — data stays on the device. The app should look clean, professional, modern, and futuristic, not like a generic CRUD form.

Locked-in decisions (from requirements clarification):
- **Platform**: Progressive Web App (PWA) — installs to the phone home screen from the browser, works fully offline after install. No app store.
  - **Revised 2026-09-04**: a native Android wrapper was added after the PWA install route turned out to be a dead end on a dev server. Chrome refuses to offer PWA installation for an origin with a self-signed certificate, so `npm run dev` + a LAN IP can never install to an Android home screen — the certificate warning can be dismissed for browsing, but the install prompt stays suppressed. Rather than require a public host, `npm run apk` now wraps the same web build in a Capacitor WebView shell and produces a signed, shareable `.apk`. The PWA path still works and is still the only option for iPhone (Apple allows no sideloading), but it needs real HTTPS hosting. See [`android-apk.md`](android-apk.md).
- **Storage**: 100% on-device via IndexedDB (Dexie.js wrapper). No backend, no login.
- **Backup**: Manual export/import (JSON full backup + CSV for expenses) — no auto cloud sync.
- **v1 features**: expense CRUD, categories & tags, charts & analytics, budgets & alerts, recurring expenses.

## Tech Stack

- **Framework**: React 19 + Vite + TypeScript
- **Styling**: Tailwind CSS v4 (CSS-first config via `@theme` in `src/index.css` — no `tailwind.config.ts` in v4), dark-first design tokens (see Design System below)
- **Data layer**: Dexie.js (IndexedDB) + `dexie-react-hooks`' `useLiveQuery` as the reactive data source — no separate Redux/Zustand store needed for v1
- **Routing**: `react-router` (client-only) — gives correct Android back-button/back-gesture behavior for free; Add/Edit Expense is a route rendered as a bottom-sheet overlay via the background-location pattern, not a full page swap
- **Charts**: Recharts (SVG-based, easy theming to match the accent-gradient design, sufficient for personal-scale data volumes)
- **Icons**: `lucide-react`
- **Animation**: `framer-motion`, used selectively (list enter/exit, sheet slide-up, progress-ring fills, swipe-to-delete) — plain Tailwind transitions for simple hover/press states
- **Forms**: plain `useState`/`useReducer` + small validators in `lib/validate.ts` — no react-hook-form, forms are small (5-8 fields) with custom controls
- **PWA tooling**: `vite-plugin-pwa`, Workbox `generateSW` strategy, `registerType: 'prompt'` (never silently reload and drop unsaved input)
- **Font**: `@fontsource-variable/inter` — self-hosted, no runtime Google Fonts CDN call

## Folder Structure

```
expense_tracker_app/
├── public/icons/                    # icon-source.svg, icon-192/512.png, icon-maskable-192/512.png,
│                                     # apple-touch-icon.png (180x180)
├── src/
│   ├── main.tsx  App.tsx
│   ├── app/                         # BottomNav.tsx, AddFab.tsx, PwaUpdatePrompt.tsx
│   ├── db/                          # (Phase 1+) ONLY place that talks to IndexedDB
│   │   ├── db.ts                    # Dexie instance + version()/upgrade() chain
│   │   ├── seed.ts                  # default categories, first-run only
│   │   └── repositories/expenses.ts categories.ts budgets.ts recurring.ts
│   ├── features/
│   │   ├── expenses/  budgets/  recurring/  dashboard/  settings/
│   │   └── (each with components/, hooks/, pages/ as needed)
│   ├── components/ui/               # Card (done); Button, Sheet, Input, Chip, ProgressRing… (Phase 1+)
│   ├── hooks/                       # useInstallPrompt, etc. (Phase 1+)
│   ├── lib/                         # currency.ts, dates.ts, csv.ts, validate.ts (Phase 1+)
│   ├── types/                       # (Phase 1+)
│   └── index.css                    # Tailwind v4 entry + @theme design tokens
├── vite.config.ts  tsconfig.json  index.html
```

`db/` is a hard boundary — all table access goes through `repositories/*`. `features/*` co-locate a screen with only the hooks/components it uses.

## Data Model (Dexie / IndexedDB)

```ts
categories:      { id, name, icon, color, isDefault, sortOrder, createdAt }
expenses:        { id, amountMinor, date /* 'YYYY-MM-DD' */, categoryId, tags: string[],
                   notes, recurringRuleId, isRecurringInstance, createdAt, updatedAt }
budgets:         { id, scope: 'overall'|'category', categoryId, amountMinor,
                   period: 'monthly', createdAt, updatedAt }
recurringRules:  { id, label, templateCategoryId, templateAmountMinor, templateNotes,
                   templateTags, frequency: 'weekly'|'monthly', interval, dayOfMonth|weekday,
                   startDate, nextRunDate, lastRunDate, isActive, endDate, createdAt, updatedAt }
```

- `amountMinor` stores integer cents/paise — avoids float rounding on money.
- Indexes: `[categoryId+date]` compound index on expenses (drives chart queries), `*tags` multiEntry index, `&[scope+categoryId]` unique index on budgets (prevents duplicate budget rows).
- Add tables/fields via incremental `db.version(N).stores(...)` calls; only bump version when an index string changes or backfill is needed. Never repurpose a field's meaning in place — add a new field and migrate via `.upgrade().modify()`.
- IDs: Dexie default `++id` autoincrement. Backup/restore uses full-replace `bulkPut` with original ids preserved (valid because it's single-user full-restore, not a merge).
- Seed default categories on first run (check `categories` table empty in an app-bootstrap effect).

## Recurring Expense Logic

No backend/persistent process exists, so recurring expenses use **check-on-app-open reconciliation**:
1. On app bootstrap, find `recurringRules` where `isActive && nextRunDate <= today`.
2. For each due rule, loop while `nextRunDate <= today` (capped ~24 iterations as a safety valve): clone the template into a new expense dated `nextRunDate`, tag with `recurringRuleId`, compute next date via `date-fns` (`addMonths`/`addWeeks`, clamping month-end edge cases).
3. Wrap each rule's catch-up loop in one Dexie transaction so a crash mid-loop can't desync `nextRunDate` from what was actually written.
4. This naturally backfills missed periods (phone closed for 2 months → both charges auto-logged on next open) and surfaces a summary toast ("3 recurring expenses auto-logged: Rent, Netflix, Gym"). Auto-logged rows get a "recurring" badge; each rule has a pause toggle and a manual "Run now" action.

**Known platform limitation (document, don't fight it)**: iOS Safari PWAs can't schedule notifications independent of the app being opened — there's no backend to trigger Web Push, and no OS-level "wake my closed PWA" API. v1 will not promise push reminders; visibility comes from the reconciliation toast and an "upcoming this month" dashboard widget.

## Offline / PWA Strategy

- **Precache everything** (Workbox `generateSW`): hashed JS/CSS, `index.html`, manifest, icons, self-hosted fonts. Confirmed in Phase 0's build: 24 precache entries, ~527 KiB.
- **Manifest**: `display: 'standalone'`, `start_url`/`scope: '/'`, `orientation: 'portrait'`, `categories: ['finance']`. Icons: 192/512 "any" + 192/512 "maskable" for Android, plus a separate `apple-touch-icon.png` (180×180, opaque bg) since iOS ignores the manifest for home-screen icons.
- **Safe updates**: `registerType: 'prompt'` (not `'autoUpdate'`) — `src/app/PwaUpdatePrompt.tsx` uses `useRegisterSW()`'s `needRefresh` state to show an "Update available" toast with a manual Reload button, so a background update never reloads mid-edit and drops unsaved input.
- Since there's no cloud backup, the export feature (Phase 5) is the real safety net — surface a "last backup exported: N days ago" nudge in Settings.
- **Local HTTPS for dev/testing**: `vite-plugin-mkcert` is wired into `vite.config.ts` (skippable via `SKIP_MKCERT=1` env var for quick plain-HTTP UI iteration). The first real `npm run dev` run needs an interactive Windows UAC approval to install the local CA — this can't be automated from a non-interactive shell, so it must be run once by hand.

## Design System ("clean, professional, modern, futuristic")

- **Palette**: dark-first. Near-black base (`#0B0F19`), lighter elevated `surface`/`surface-hi` card colors, indigo→cyan accent gradient (`accent-from` → `accent-to`) for primary actions/active nav/progress rings. Budget status tokens defined: `safe` (emerald) / `warn` (amber) / `danger` (rose).
- 12 fixed category color tokens (`cat-1`…`cat-12`) defined once in `src/index.css`, to be reused everywhere (chip, list badge, chart legend) once categories ship in Phase 1.
- **Typography**: self-hosted variable Inter; a `tabular` utility class for aligned money digits.
- **Layout**: rounded-2xl `Card` component (`src/components/ui/Card.tsx`) for every discrete unit; backdrop-blur glassmorphism on the bottom nav and the Add-Expense bottom sheet.
- **Navigation**: fixed bottom tab bar (Home / Expenses / Budgets / Recurring / Settings) — `src/app/BottomNav.tsx` — with a raised gradient-filled circular Add-Expense FAB — `src/app/AddFab.tsx`.
- **Motion**: minimal by choice. The reconcile toast uses a CSS keyframe (`animate-drop-in`, disabled under `prefers-reduced-motion`); framer-motion is still a dependency for future count-up totals / progress-ring fills / swipe-to-delete, but importing it for one fade cost ~120 KB, so it stays unimported until there's enough motion work to justify the weight.

## Phased Build Roadmap

**Phase 0 — Scaffold + PWA installability skeleton — ✅ done**
Vite+React+TS+Tailwind v4 with design tokens; vite-plugin-pwa configured with full manifest + all icon sizes (generated from `public/icons/icon-source.svg`); bottom-nav shell + 5 placeholder routes + Add-Expense bottom-sheet overlay route; self-hosted Inter font wired in.
*Verified*: `npm run build` succeeds (24 precached entries, ~527 KiB); dev server renders all 5 tabs and the add-expense sheet with no console errors (checked via a headless Playwright smoke test — screenshots + `console --errors` were clean, then the temporary Playwright dev-dependency was removed).
*Still needs a manual, on-device check* (can't be done from this environment): run `npm run dev`, approve the mkcert UAC prompt once, open the printed Network URL on your phone, install to home screen, then verify it relaunches correctly in airplane mode. See README.md.

**Phase 1 — Core expense CRUD + categories — ✅ done**
`db.ts` version(1) schema (`categories`, `expenses` tables), default 12-category seed, real Add/Edit Expense form, expense list grouped by day with running totals, category management (custom icon+color) at Settings → Categories.
*Verified*: `tsc`, `oxlint`, and `npm run build` all clean; a scripted browser check confirmed add/edit/delete for both expenses and categories work end-to-end and persist across reload.
*Bugs found and fixed during review* (a 3-dimension review pass — correctness, UI consistency, build integrity — followed by adversarial verification of every finding): amount parsing used raw `parseFloat`, so a comma thousands-separator (`"1,234.56"`) silently saved as `$1.00` with no error — replaced with a shared `parseAmount()` that also now rejects non-finite input like `"Infinity"`; the Add-Expense form's default date was computed once at module load instead of per-open, going stale across a midnight boundary; the 12 category colors were hardcoded in three separate places (now a single source of truth at `src/lib/categoryPalette.ts`, with the actually-dead `--color-cat-*` CSS tokens removed); several icon buttons on the Categories page had ~16-28px tap targets with no delete confirmation (bumped to ~32-40px, added a confirm prompt); the Dashboard was missing its loading skeleton and page heading; `DayGroup` had hand-rolled a card surface instead of reusing the shared `Card` component. Also found via manual testing (not the automated review): direct navigation/refresh on `/expenses/new` rendered blank (fixed with a fallback route), and React StrictMode's double-invoked effect raced `seedDefaultCategories()` into seeding 24 categories instead of 12 on first load (fixed with an in-session promise guard + transaction).

**Phase 2 — Dashboard & analytics — ✅ done**
Current-month total, spend-by-category donut (Recharts) with a percent-of-total legend, a 6-month trend bar chart, a top-5-expenses list, and a month switcher (`useMonthParam`, URL-backed via `useSearchParams`, capped at the current month).
*Verified*: `tsc`, `oxlint`, and `npm run build` all clean; a scripted browser check added real expenses, confirmed the donut tooltip shows on hover/tap with correct name+amount, and confirmed malformed `?month=` URL values (garbage text, out-of-range like `2026-13`, empty string) no longer crash the page.
*Bugs found and fixed*: `useMonthParam` had no format validation, so any malformed `month` URL value flowed straight into date-fns and threw, white-screening the whole app with no error boundary to catch it — now validated against a strict `YYYY-MM` pattern with a safe fallback to the current month. The category donut had no `<Tooltip>` at all, directly contradicting this phase's own "touch/tap tooltips work" acceptance criterion — added, styled to match the app's dark theme. The donut's legend used a plain color dot instead of the same `CategoryChip` used one section below it for Top Expenses — switched to `CategoryChip`, and added the "% of Total" figure per category (carried over from the user's prior Excel tracker). The trend chart's X-axis text was smaller/lower-contrast than every other label in the app, had no empty-state for a 6-month window with zero spending, and left its Tooltip's hover-cursor unstyled — all fixed, plus its hardcoded hex colors were swapped for the theme's CSS variables. The Dashboard's loading skeleton (2 generic cards) didn't match the shape of the loaded content (up to 4 blocks) — resized to 3 cards approximating hero-total/donut/trend. Three placeholder screens (Budgets, Recurring, Settings) had stale "Phase N" copy left over from before Income & Savings was inserted as the new Phase 3 — renumbered to match.
*Process note*: one of this phase's own review-verification agents temporarily stubbed out the two Recharts-importing files mid-review as part of its own fact-checking method, which raced against other verification agents reading those same files in parallel and caused 3 legitimate findings (trend-chart font size, missing empty state, unstyled tooltip cursor) to be wrongly auto-refuted. Caught by manually re-reading the live file after noticing two verify agents disagreed about its content, then independently re-assessed and fixed those 3 findings anyway. Future review-workflow prompts should explicitly forbid verification agents from modifying files, even temporarily.
*Bug reported by the user post-launch (2026-08-11)*: adding a new expense while the Dashboard's month switcher was pinned to a past/future month returned the user to that same stale month afterward — the expense saved correctly, but appeared to be "missing" because the screen was silently still showing a different month than expected (the Expenses tab, which has no switcher, showed it fine). Reproduced exactly via a scripted repro, then fixed in `AddEditExpensePage.tsx`: on save (create or edit), if the background page being returned to is the Dashboard, its `month` URL param is now rewritten to match the saved expense's actual date before navigating back, so the just-saved entry is always visible immediately. Deleting still returns to wherever the user was, unchanged — there's nothing new to "show" after a delete.

**Phase 3 — Income & savings — ✅ done**
Added after reviewing a PDF export of the user's previous Excel-based tracker ("Monthly Expense Tracker & Analyzer"), which centered on Monthly Income → Remaining Balance and Savings Rate — a dimension this app had no equivalent for. Shipped: a per-month income figure (`monthlyIncome` table, Dexie version 2 — additive only, version(1) untouched), an `IncomeRow` on the Dashboard (tap to set/edit via `IncomeSheet`), and a `StatsGrid` card showing Remaining Balance, Savings Rate, Daily Average, and Top Category. Skipped the "optional" Savings-vs-Spending donut — the two numeric stat tiles already convey the same ratio without a redundant chart.
*Verified*: `tsc`, `oxlint`, and `npm run build` all clean; a scripted browser round-trip confirmed setting $3000 income against $86.40 of expenses correctly shows $2,913.60 remaining and 97% savings rate, confirmed the edit sheet prefills the existing amount, and confirmed the new "Clear income" button correctly reverts the month to its unset state (Remaining/Savings rate both back to "—", not a misleading figure).
*Done when*: entering/editing income for a month immediately updates Remaining Balance and Savings Rate for that month; a month with no income set doesn't show a nonsensical savings rate — confirmed both directions (unset → "—", set → real numbers, cleared → back to "—").
*Bugs found and fixed* (two review rounds — the first got cut short by a session limit mid-review with the correctness dimension never running at all; resumed and it caught real bugs the first pass missed):
- **Race condition**: `setIncomeForMonth`'s read-then-write wasn't wrapped in a transaction, so two overlapping saves for the same month could both see "no existing record," one would succeed and the other would throw an unhandled `ConstraintError` against the unique `monthKey` index — with no `catch` anywhere in the call chain, the save would silently fail with no error shown. Fixed with a `db.transaction(...)` wrapper plus a `try/catch` in `IncomeSheet` that surfaces a real error message.
- **Misleading "Remaining" figure**: `remainingBalanceMinor` had no unset-income guard, unlike its sibling `savingsRatePercent` — so with no income set, "Savings rate" correctly showed "—" while "Remaining" showed a glaring red negative dollar figure right next to it, implying overspending against an income that was never entered. Fixed by giving both functions the same `null`-when-unset contract.
- **Stale month on switch**: `IncomeSheet`'s amount field was seeded once via `useState` from `currentAmountMinor` with no `key` on the element, so if `monthKey` changed while the sheet stayed mounted (reachable via keyboard Tab past the backdrop to the still-enabled MonthSwitcher buttons, since no bottom sheet in this app traps focus — a broader a11y gap deferred to Phase 7's accessibility pass), Save would write the previous month's stale amount under the new month. Fixed with `key={monthKey}` on `<IncomeSheet>`, forcing a fresh remount (and fresh prefill) on every month change.
- **UI/consistency**: the "+ Set monthly income" prompt was bare 12px text with no button chrome — easy to miss as a tappable CTA; both income-row states were under the app's own documented ~44px tap-target bar (the same bug class fixed twice already, in Phase 1 and Phase 2); the "Top category" stat tile showed bare colored text instead of the `CategoryChip` pattern used everywhere else, with no amount unlike its three sibling tiles; the loading skeleton didn't account for the two new sections; there was no discoverable way to clear income other than blanking the field and hitting the generic Save button; and the income row's `aria-label` announced the raw `"2026-08"` month key instead of "August 2026". All fixed.

**Phase 4 — Budgets & alerts — ✅ done**
`budgets` table (Dexie version 3, `&[scope+categoryId]` unique index), overall + per-category budgets, `BudgetProgressBar` with safe/warning/danger thresholds at 80%/100%, and an overall-budget card on the Dashboard.
*Done when*: crossing 80%/100% of a budget flips colour state correctly; budgets reset cleanly each new month (spend is queried per month, the budget row itself is a standing monthly figure).
*Bug found later* (during the Phase 5-7 pass): the "By category" list was built from `sumByCategory(expenses)`, so a category with no spending **this month had no row at all and no way to set a budget** — a budget you can only create after overspending. Now every category gets a row (highest spend first, then the categories' own order).

**Phase 5 — Recurring expenses — ✅ done**
`recurringRules` table (Dexie version 4; `expenses.recurringRuleId` already existed from version 1, so no backfill was needed). Shipped: `src/lib/recurrence.ts` (pure schedule maths), `src/db/repositories/recurring.ts` (CRUD + transactional catch-up), `src/features/recurring/lib/reconcile.ts` (app-open reconciliation), a full Recurring screen (create/edit/pause/resume/delete/"Log now"), a "Recurring" badge on auto-logged expenses, and a summary toast on open.
*Design decisions worth remembering*:
- `isActive` is **not** indexed — IndexedDB keys can't be booleans. Due-rule lookups range over the indexed `nextRunDate` and filter active in memory.
- `dayOfMonth`/`weekday` are *derived* from `startDate` rather than entered separately, so the anchor can never disagree with the start date.
- Monthly steps re-anchor on the rule's own `dayOfMonth` (`startOfMonth` → `setDate(min(day, daysInMonth))`) instead of advancing from the last run date. Advancing naively makes a day-31 rule drift permanently after any short month clamps it (Feb 28 → Mar 28, not Mar 31).
- Catch-up runs as **repeated bounded transactions** (24 instances each) rather than one hard 24-cap: chunking keeps a crash from desyncing `nextRunDate` from what was written, while still fully catching up a badly overdue rule in a single app open.
- Resuming a paused rule **fast-forwards past the paused periods** instead of back-logging them — a subscription paused for three months shouldn't produce three charges the moment it's switched back on.
- "Log now" dates an overdue rule at the period it belongs to, but a rule paid *early* at today's date (that's when the money left), while advancing the cycle from the rule's own `nextRunDate` either way. Future-dating it would have hidden the expense from every screen.
- Deleting a rule clears the `recurringRuleId` backlink on its logged expenses instead of leaving them pointing at a rule that no longer exists (they keep `isRecurringInstance`, so the badge stays). This also keeps backups internally consistent.
*Verified*: 29 assertions on the pure date maths (day-31 across Feb/30-day months in leap and non-leap years, `interval > 1`, weekly, full catch-up walks) via a throwaway `jiti` script, then removed. End-to-end in a real headless Chrome against the production build: a rule started 3 months back auto-logged exactly 4 instances on next open with the right dates, the toast named it, reopening did **not** double-log, pause/resume/Log-now/delete all behaved, and deleting the rule left its 5 logged expenses intact.

**Phase 6 — Export/import backup — ✅ done**
`src/db/repositories/backup.ts` (dump/restore) + `src/features/settings/lib/backup.ts` (envelope, validation, CSV) + a Backup & restore card in Settings with a "last backup" nudge (timestamp in `localStorage`).
- Backup envelope: `{ appId: 'expense-tracker', schemaVersion, exportedAt, data: { …5 tables } }`. The `appId` and a `schemaVersion` newer-than-supported check are what make "wrong file" failures legible.
- The validator runs **entirely in memory before any database call**: per-row field/type guards, integer-and-positive id checks, `YYYY-MM-DD` date checks, duplicate-id detection, the two unique-index constraints (one income row per month, one budget per target), and **referential integrity** (no expense/budget/rule may point at a category or rule the file doesn't contain). A file that fails any check changes nothing.
- Restore is `clear()` + `bulkPut()` for all five tables inside **one** transaction, so a failure part-way rolls back rather than leaving the database half-wiped. Restoring explicit high ids is safe: per the IndexedDB spec, storing a record with a numeric key at or above the store's key generator advances that generator, for `put` as well as `add` — verified in-browser by adding a new expense immediately after a restore.
- CSV is `Date, Category, Amount, Notes, Tags, Recurring` with RFC 4180 quoting, bare `X.XX` amounts (not the `₹`-formatted display string, which spreadsheets read as text), a UTF-8 BOM so Excel-on-Windows doesn't mangle non-ASCII notes, and a formula guard (apostrophe **and** quoting) on fields starting with `=`, `+`, `-` or `@`.
*Verified*: 36 assertions on the envelope/validator/CSV via a throwaway `jiti` script (valid round-trip preserves every row; junk, wrong-app, future-schema, string amounts, float/negative ids, malformed dates, duplicate ids, dangling references and duplicate unique keys are all refused with specific messages), then removed. End-to-end: export → wipe the whole IndexedDB → import restored everything, a junk file and a damaged-row file were both refused with the existing data left untouched, and the CSV came out with the right BOM, header and row count.

**Phase 7 — Install flow, accessibility & hardening — ✅ done (animation deferred)**
- **Install flow** (the "make it downloadable" part): `src/hooks/useInstallPrompt.ts` captures `beforeinstallprompt` **at module load**, because Chrome can fire it before React mounts, and replays it to the Settings card. `InstallAppCard` branches four ways: a real one-tap Install button where the browser offers one, Share → Add to Home Screen instructions on iOS (which never fires that event), a browser-menu hint elsewhere, and nothing at all once the app is already running standalone.
- **Error boundary**: `src/app/ErrorBoundary.tsx` wraps the app in `main.tsx`. Previously any render-time throw white-screened the app with no way back; it now shows the error with a manual Reload button and a reminder that the data is still on the device.
- **Sheet accessibility**: `src/hooks/useSheetDismiss.ts` gives every bottom sheet Escape-to-close, backdrop-tap-to-close, `role="dialog"`/`aria-modal`, a Tab focus trap, and focus restoration on close. Previously no sheet trapped focus (Tab reached the bottom nav behind it) and only the small X button could close them — the a11y gap Phase 3 deferred to here.
- **Tap targets**: every icon button that was ~32px (sheet close buttons, Categories back/edit/delete, month chevrons, update-prompt actions) is now ≥44px, matching the `min-h-11` convention the codebase already used in one place.
- **Missing error handling**: `AddEditExpensePage` (save *and* delete) and `CategoryFormSheet` used `try/finally` with no `catch`, so a failed write silently did nothing; both now surface a message like their sibling sheets already did. Expense deletion also gained the confirmation prompt every other destructive action in the app already had.
- **Month navigation gap**: the Expenses list was hardcoded to the current month with no switcher, so back-dated expenses (exactly what recurring catch-up creates) were invisible there. It now uses the same URL-backed `useMonthParam` + `MonthSwitcher` as the Dashboard, and the switchers' forward cap is "current month **or** the furthest month that actually holds an expense" (`useMaxNavigableMonth`), so a future-dated expense can't hide either. The Dashboard's hero label no longer says "This month" while showing a different one.
- **Category deletion integrity**: `deleteCategory` only checked for expenses, so deleting a category still referenced by a budget or a recurring rule left dangling rows. It now refuses for any of the three, naming what blocks it.
- **Dedup**: `toEditableAmount` (cents → editable string) and `withAlpha` (category hex → tinted background) replaced logic copy-pasted across three sheets and two components respectively.
- *Deferred*: framer-motion micro-interactions. It stays in `package.json` for that future work but is deliberately **not imported** — a single toast fade pulled ~120 KB (39 KB gzipped) into the bundle, so the toast animates with a CSS keyframe (`animate-drop-in`, with a `prefers-reduced-motion` opt-out) instead. Total bundle grew only ~39 KB raw for both new features.
*Verified*: `tsc`, `oxlint` and `npm run build` clean; 50 end-to-end assertions in headless Chrome against the production build, including service-worker registration (active), the manifest being installable (`standalone`, `start_url: '/'`, 4 icons incl. maskable), all icon files returning 200, Escape/backdrop sheet dismissal, and zero console errors across the whole run. The temporary `playwright-core` dev dependency was removed afterwards.
*Still needs a manual, on-device check* (impossible from this environment): install to a real phone's home screen over HTTPS, then verify the full offline flow in airplane mode. See README.md.

**Phase 8 — Light/dark theme, money accounts, search, quick-add, PIN lock, Android reminders & shortcut — ✅ done**
Requested directly by the user (not derived from the original v1 scope): a switchable light/dark theme, and an "account center." The latter turned out to mean two things at once — a profile/preferences hub (folded the old Settings tab into `/account`) *and* actual money accounts with balances, which is the bigger addition. Also approved in the same round: quick-add + duplicate, search & filters, PIN lock, and native reminders — all judged genuine efficiency gaps, not scope creep.

- **Theme**: `src/index.css` replaced every hardcoded `white/black`-opacity utility (194 occurrences across 29 files) with semantic tokens (`content`/`muted`/`subtle`/`faint`, `line`/`elevated`/`pressed`/`backdrop`) redefined under `:root[data-theme='light']`; `useTheme` resolves `system`/`light`/`dark` and writes `data-theme` before first paint (`applyStoredTheme()` called from `main.tsx`, ahead of `render()`, so there's no dark-then-light flash). *Bug caught by contrast-checking the rendered page, not by eye*: the light theme's `subtle`/`faint` text failed WCAG (4.23:1 and 2.74:1 against white) with the same alpha values that worked on the dark theme's near-black — opacity contrast doesn't transfer between a light and a dark base; raised to 4.8:1 / 3.4:1.
- **Accounts**: new `accounts`/`transfers`/`preferences` tables (`db.ts` version 5, with an `upgrade()` that funnels every pre-existing expense/income/rule into one starting "Cash" account so balances open at something real instead of nonsense). Every expense, income entry and recurring rule now has an `accountId`; `computeBalances()` derives each account's running balance from its opening balance + every expense/income/transfer that touches it — read fresh each time rather than cached, so it can't drift. Transfers move money between two of the user's own accounts without counting as spend.
- **Search & filters**: `/expenses/search` — text query plus category/account/tag/date-range/amount-range filters, all client-side (personal-scale data). `findFrequentExpenses()` surfaces the dashboard's "Quick add" chips from genuine repeat history (same category + amount + note, seen ≥2× in 60 days) rather than a manually-curated template list, so it can't go stale.
- **Duplicate**: `AddEditExpensePage` can clone the open expense dated today and jump straight into editing the copy, for "this again, but the amount's different today."
- **PIN lock**: `src/lib/pin.ts` (PBKDF2-SHA256 via Web Crypto) + `useAppLock` — locks the instant the app is backgrounded, no grace period, since a PIN protects the screen rather than the (unencrypted) data underneath. *Bug caught by simulating a backgrounding event in-browser, not by inspection*: an `isLockConfigured` gate — meant to let "turn the lock on" elsewhere in the session take effect without a reload — only ever refreshed inside an effect keyed on `isLocked` itself, so a PIN set for the first time mid-session could never actually engage; the app appeared to just... not lock. Removed the redundant gate — `isLockEnabled()` is already re-read from storage fresh at the moment of each visibility change, so no cached "is it configured" flag was needed at all.
- **Reminders & shortcut (Android/APK only)**: `@capacitor/local-notifications` for a daily log reminder, a "bill due tomorrow" notification rescheduled from scratch whenever the live recurring-rules query changes, and a backup nudge scheduled 30 days after each export; `@capacitor/app` + a second `AndroidManifest.xml` intent-filter (`expensetracker://add-expense`) + `res/xml/shortcuts.xml` for a long-press home-screen "Add expense" shortcut. All gated behind `Capacitor.isNativePlatform()` so the web build never prompts for a permission it can't act on.
- *Bug found and fixed, unrelated to any single feature above*: `useInstallPrompt`'s "already installed" check used `'Capacitor' in window` — which is true in the **plain web build too**, since merely importing `@capacitor/core` anywhere (as the new accounts/notifications code now does) defines that global as a side effect, regardless of platform. This silently killed the Phase 7 install card in every build from this phase onward. Fixed to `Capacitor.isNativePlatform()`, the actual runtime signal the native WebView injects — caught by a web-build regression check, not by reasoning about the change up front.
*Verified*: `tsc`, `oxlint` and `npm run build` clean throughout. Two rounds of headless-Chrome end-to-end runs (temporary `playwright-core`, removed after) against the production build covered: light/dark contrast and persistence-across-reload; a second account's balance correctly reflecting an expense and a transfer; text/category/account search filters; a quick-add chip appearing after two repeats and logging + toasting correctly; duplicate opening a new expense id; the PIN lock engaging on a simulated background event, rejecting a wrong PIN, accepting the right one, and turning back off; and the install card rendering correctly post-fix — both real bugs above were caught by these runs, not by review. The APK was separately rebuilt with both new native plugins synced, and `aapt2 dump` confirmed the merged manifest actually contains the notification permissions, the `expensetracker://add-expense` intent-filter, and a correctly-resolved `shortcuts.xml` pointing at the right icon and intent — checks a device/emulator would normally catch, substituted here since neither was available.
*Deferred*: biometric unlock (fingerprint/face) — the PIN is the whole of Phase 8's lock; a proper biometric prompt needs either WebAuthn platform-authenticator support inside a Capacitor WebView or a dedicated native plugin, neither verified in this environment, so it wasn't half-implemented. **Done in Phase 9, below.**
*Still needs a manual, on-device check*: whether Android actually delivers the scheduled notifications and honors the long-press shortcut — both depend on real OS behavior (AlarmManager, launcher) that can't be exercised from this environment.

**Phase 9 — Side (passive) income, fingerprint unlock — ✅ done**
Both requested directly by the user. "Passive income" turned out to mean: calculated into the same Remaining Balance/Savings Rate total as main income, but never merged with it in the UI — two figures, one total.

- **Side income**: `MonthlyIncome` gained `passiveIncomeMinor` (main income stays in `amountMinor`, unrenamed, so every existing call site that already read it kept working). `IncomeSheet` now has two amount fields; leaving one blank means "no contribution from this", not an error — the previous single-field validation (`amount > 0` required) would have wrongly rejected a retiree entering only side income with the main field empty, so it was replaced with an isolated per-field "if you typed something, it has to be a valid amount" check that treats each blank field as a real 0 rather than a shared error path. `IncomeRow` shows main income as before with side income as a smaller "+ ₹X side" line beneath it, only when it's nonzero. Deliberately no separate account per income type — both still share the one "Paid into" account the sheet already had, since splitting that would need a second `AccountPicker` and a second field on every affected type for a distinction the user didn't ask for.
- No `db.ts` version bump: `passiveIncomeMinor` is a new field, not an index, so old rows simply don't have it — every read site defaults with `?? 0` instead of migrating existing data, which is enough since Dexie doesn't enforce a schema on non-indexed fields. The **backup format** needed the stricter treatment though, since its validator checks shape explicitly: `BACKUP_SCHEMA_VERSION` bumped to 3, `migrateLegacyBackup` restructured so each version gap (pre-accounts, pre-side-income) backfills independently and composes, and `computeBalances` adds `passiveIncomeMinor ?? 0` into the same account `amountMinor` already credits.
- **Fingerprint unlock**: `@aparajita/capacitor-biometric-auth` (the only plugin on the Capacitor-8-compatible list at build time), layered on the PIN rather than replacing it — there's no separate recovery story for a lost fingerprint, so the PIN stays the thing setup and "forgot" are built around. `LockScreen` auto-prompts biometrics once per lock if enabled (guarded against React StrictMode's dev-only double-invoke, which would otherwise fire two native prompts back to back) and offers a manual retry button; declining or failing falls through to the PIN pad exactly as if biometrics didn't exist. Turning it on in Account → App lock requires actually succeeding a live prompt first, not just flipping a switch — otherwise "on" could silently mean "always falls through to the PIN anyway" with no way to tell until the next lock. Turning the PIN off turns biometrics off with it, so it can never be left "on" with nothing to fall back to.
- Two Android resources the plugin's own `AuthActivity` requires but doesn't provide: an `AppTheme.Transparent` style (`styles.xml`) and a `title_activity_auth_activity` string — both added by hand; see [`android-apk.md`](android-apk.md#native-plugins-in-use).
*Verified*: `tsc`, `oxlint` and `npm run build` clean. Headless-Chrome end-to-end (temporary `playwright-core`, removed after): both income fields present and independently editable, Remaining Balance and Savings Rate correctly including side income, both fields correctly prefilling on reopen, and — the scenario the whole feature exists for — side income alone (main left blank) correctly producing a real savings rate instead of the "unset" dash. Also re-ran the full Phase 8 regression suite (theme, accounts, search, quick-add, PIN lock) to confirm nothing broke. The APK was rebuilt with all three native plugins now syncing together; `aapt2 dump` confirmed `USE_BIOMETRIC`/`USE_FINGERPRINT` merged in and — the part that would have failed the Gradle build outright if wrong — that `AuthActivity`'s `@style` and `@string` references both resolve to the two hand-added resources.
*Still needs a manual, on-device check*: the biometric prompt itself — whether it actually recognizes an enrolled fingerprint and unlocks, versus falling through correctly on a device with none enrolled — depends on real hardware and enrollment state neither available nor fakeable from this environment.

## Verification Approach

Testing is primarily manual smoke-testing on a real phone, since this is a UI-heavy single-user app.

**Important**: plain `http://<lan-ip>` won't let the phone register a service worker (secure-context requirement) — use one of:
- `npm run dev` with mkcert (default) and click through the phone browser's self-signed-cert warning — the origin is still `https://`, so the SW registers.
- USB debugging + `chrome://inspect` (port-forwards phone traffic as localhost).

Per-phase checks are listed inline above ("Done when"); the full end-to-end offline smoke test (Phase 6) is the final v1 acceptance check.

## Critical Files

- `src/db/db.ts` — Dexie instance, version()/upgrade() chain; the schema backbone
- `vite.config.ts` — vite-plugin-pwa + Tailwind + mkcert configuration
- `src/index.css` — Tailwind v4 `@theme` tokens defining the look
- `src/lib/recurrence.ts` — pure recurrence maths (the day-31 anti-drift rule lives here)
- `src/features/recurring/lib/reconcile.ts` — app-open catch-up orchestration
- `src/features/settings/lib/backup.ts` — backup envelope, import validator, CSV writer
- `src/hooks/useInstallPrompt.ts` — install-prompt capture (module-load listener, by necessity)
- `src/hooks/useSheetDismiss.ts` — shared Escape/backdrop/focus-trap behaviour for every sheet
- `src/features/accounts/lib/balances.ts` — derives every account balance fresh from opening balance + expenses + income + transfers
- `src/hooks/useAppLock.ts` + `src/lib/pin.ts` — PIN lock gate and PBKDF2 hashing
- `src/lib/biometrics.ts` — fingerprint/face wrapper, layered on top of (never instead of) the PIN
- `src/lib/notifications.ts` — Android reminder scheduling, no-ops entirely on web
- `android/app/src/main/AndroidManifest.xml` + `res/xml/shortcuts.xml` — the home-screen shortcut's intent-filter and definition
- `src/App.tsx` — route table, bootstrap (seed + reconcile), background-location sheet pattern
