# AMORI

AMORI is a Russian-language, cozy, offline-first daily-life companion for self-care, habits, tasks, goals and tracking medication supply. This is a working preview, **not a clinically validated medical device and not a production-ready Google Play release**.

## Features implemented
- Adaptable daily routine and configurable task library with persisted checkoffs.
- Mood and energy check-in, low-energy suggested tasks and editable habits.
- Medication inventory, schedule, refill forecasting and cost tracking; explicit intake logging.
- Goals and prompted reflection, journal, progress dashboard and export/import backups.
- Responsive hand-drawn SVG illustrations, theme, local-first data; optional local notifications on Android.

## Preview Android installation
Push the source to a GitHub repository: the included workflow produces a **debug APK** in GitHub Actions → Artifacts. This is for testing only.

## Build locally
Node 22+, Android SDK / JDK 21:
```
npm install
npm run check
npm run build
npx cap add android
npx cap sync android
npm run configure:android
cd android && ./gradlew assembleDebug
```

## Before publishing
- Google Play requires a release-signed Android App Bundle (AAB), an upload key, Play App Signing, compliance documentation and tests; **do not publish the debug APK**.
- Configure production app ID and icon; generate original artwork assets and screenshots.
- Implement secure storage/encryption for sensitive medical details and a tested data-deletion process. Data currently uses localStorage without encryption. Never store real patient medical data in this preview on shared devices.
- Verify exact Android alarm/notification behavior on real devices, including scheduled reminders after reboot and permission denial.
- Complete privacy policy, data safety form, health-app policy declarations and professional clinical/safety review.
- Restrictive app blocking is intentionally **not implemented**: Android API and Play policy review are needed, and an emergency bypass must always remain available.

AMORI does not diagnose, prescribe, change dosages, verify actual ingestion, or replace medical advice.
