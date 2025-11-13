
Mine Predictor — Expo project
=============================

This is an Expo React Native project bundle for the "Mine Predictor" app (5x5 grid, random/tracking/seeded/scanner modes).

Files included:
- App.js             (main app file)
- package.json
- app.json
- README.md

How to build an APK (recommended: use Expo/EAS)
------------------------------------------------
1. Install prerequisites:
   - Node.js (16+), npm or yarn
   - Expo CLI: `npm install -g expo-cli` (optional)
   - Option A (quickest): Use `expo` managed workflow + EAS to build a standalone APK.
     - Install EAS CLI: `npm install -g eas-cli`
     - Log in to an Expo account: `eas login` (create one if needed)
     - Configure credentials: `eas build -p android --profile preview`
     - Follow EAS prompts. The resulting APK will be available for download from Expo.
   - Option B (local, using Android Studio):
     - Install Android Studio and set up Android SDK + emulator or device.
     - Run `npm install` then `expo prebuild` then `expo run:android`.
     - For a signed release APK, follow React Native / Android Studio instructions to generate a signed APK.

2. To run in development:
   - `npm install`
   - `npm start` (or `expo start`)
   - Use the Expo Go app on Android to scan the QR code, or run `expo run:android`.

Notes
-----
- The project uses AsyncStorage for persistence.
- Seeded deterministic predictions use SHA-256 via expo-crypto.
- This bundle is meant so you can build the APK yourself. I cannot build and deliver a signed APK from here.
- If you want, you can send me the exported JSON (from inside the app) and tell me changes; I can update the source and provide a new project bundle.

