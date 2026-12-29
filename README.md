<p align="center"><img src="assets/logo.svg" alt="Nitya logo" width="96"></p>

# Nitya

A private, offline-first Android app that brings tasks, habits, a journal and an expense tracker together. Built with React Native, TypeScript and native Kotlin modules.

## Features

- **Quick add in English or Hinglish:** `Call mom tomorrow 6pm` and `Gym subah 7 baje` both become scheduled tasks. Voice input is supported.
- **Tasks:** subtasks, repeats, reminders with Done and Snooze, alarm mode, time estimates and a plan-my-day view
- **Home-screen widget:** see tasks and tick them off without opening the app
- **Habits and stats:** streaks, statistics and a year in review
- **Scribe journal:** rich text, images, moods, templates, and TXT, DOCX and PDF import and export
- **Wallet:** a built-in expense tracker
- **Privacy:** PIN and fingerprint lock, on-device SQLite storage, and encrypted backups (AES-GCM)
- **Android integration:** calendar sync, share-to-app and a Quick Settings tile

## Built with

| Part | Technology |
| --- | --- |
| App | React Native, TypeScript, React Navigation |
| Storage | SQLite (`op-sqlite`) |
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
```
