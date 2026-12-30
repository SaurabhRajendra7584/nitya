<p align="center"><img src="assets/logo.svg" alt="Nitya logo" width="120"></p>

<h1 align="center">Nitya</h1>

<p align="center">
Tasks, habits, journal and expenses in one private, offline-first Android app.<br>
<b>React Native · TypeScript · Kotlin</b>
</p>

<p align="center"><a href="https://github.com/SaurabhRajendra7584/nitya/actions/workflows/ci.yml"><img src="https://github.com/SaurabhRajendra7584/nitya/actions/workflows/ci.yml/badge.svg" alt="CI"></a></p>

## Features

**Plan the day**

- **Quick add in English or Hinglish:** `Call mom tomorrow 6pm` and `Gym subah 7 baje` both become scheduled tasks. Voice input is supported.
- **Tasks:** categories, priorities, subtasks, repeats and time estimates
- **Plan my day:** go through overdue and today's tasks one at a time: done, keep today or move to tomorrow
- **Date orb:** tap the date ball to jump between days or move a task to another day
- **Reminders:** Done and Snooze actions, alarm mode and an optional morning summary
- **Focus timers** linked to your tasks

**Build habits and reflect**

- **Habits and insights:** streaks, statistics and a shareable year in review
- **Scribe journal:** rich text, images, moods, prompts, templates, and TXT, DOCX and PDF import and export
- **Wallet:** a built-in expense tracker, with expenses logged straight from a task

**Private by design**

- On-device storage: SQLite for tasks, habits and the journal, IndexedDB for the Wallet
- PIN and fingerprint lock for the whole app or just the journal
- Passphrase-encrypted backups (AES-GCM) of tasks, notes, habits and settings. Wallet data is not part of this file

**Fits into Android**

- Home-screen widget to see and tick off tasks
- Quick Settings tile, share-to-app and calendar sync

## Design

"Pastel Paper": a warm cream canvas, slate ink and soft pastel cards. The logo is a ring for the day with an orange ball orbiting it.

## Built with

| Part | Technology |
| --- | --- |
| App | React Native, TypeScript, React Navigation |
| Storage | SQLite (`op-sqlite`); IndexedDB (Dexie) in the Wallet |
| Native modules | Kotlin: widget, app lock, encryption, speech and calendar |
| Wallet | A separate web app in `wallet/`, bundled into the Android app |
| Tests | Jest |

## Getting started

You need Node.js 22.11 or later and the [React Native Android setup](https://reactnative.dev/docs/set-up-your-environment). Nitya targets Android 7.0 and later. iOS is not supported yet, because the native modules are Android only.

```sh
git clone https://github.com/SaurabhRajendra7584/nitya.git
cd nitya
npm install
npm start
```

Then, in a second terminal:

```sh
npm run android
```

## Checks

```sh
npm test
npm run lint
npx tsc --noEmit
npm run wallet:lint
npm --prefix wallet run build
```

GitHub Actions runs these on every push to `main` and on pull requests. It does not build the Android app.
