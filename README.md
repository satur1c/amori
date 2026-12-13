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

## Work in progress: onboarding / wellbeing / mentor (PR #1)

The feature branch `feature/amori-onboarding-health-mentor` adds a 10-screen first-launch questionnaire, personalized responsibilities and routines, health measurements (blood pressure, pulse, temperature, wellbeing), a configurable mentor and time-based task reminders. First-launch state can be revisited from Settings. The woodland illustration is a locally bundled, original SVG asset and scales without overlapping HTML art.

This is an **early test build**. No phone/app blocking, background-proof wakeup challenge, encrypted medical database, clinically validated advice, or store-ready signed release is included. Android may defer or suppress notifications depending on power management and permissions. Medical and questionnaire information remains in **unencrypted localStorage**, including in unencrypted JSON exports; use only fictitious information for testing until security work is completed.

### Testing
1. Install the debug APK from the pull request's Actions artifact, after its build completes.
2. Start from a clean install to run the questionnaire; in Settings use the questionnaire link to revisit it.
3. Try creating and editing a task with time and reminder frequency, and a medication. Check notification delivery with notification permissions granted.
4. Open Health → Vitals, record a sample pulse, temperature and blood-pressure pair; delete the sample.
5. Open Mentor and test the optional math challenge and safe exit.
6. Export a backup and test import on **test data only**. Never share unencrypted backups.

This branch is separate from main until reviewed and merged.
