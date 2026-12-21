# 💩 SHIT HAPPENS — Offline Android App Source Code (Hotspot + Multi-Client Bluetooth)

A complete Android Studio Kotlin project for the uncensored **Shit Happens** fill-in-the-blank party game — **100% offline, zero internet required**.

## ✨ Highlights
- **Hybrid Offline Host (Hotspot + Bluetooth Simultaneously):**
  - **Hotspot / LAN Transport (`HotspotTransport.kt`):** Runs a multi-client TCP server (port `45455`) + UDP subnet auto-discovery beacon (port `45456`). Friends connected to your mobile hotspot see your room pop up automatically on the radar (plus manual IP fallback).
  - **Multi-Client Bluetooth Classic RFCOMM (`BluetoothTransport.kt`):** Opens **7 parallel RFCOMM service UUID channels** so up to 7 friends can connect directly over Bluetooth without Google Play Services or internet.
  - **Unified Room Hub (`RoomHub.kt`):** Hotspot players and Bluetooth players can join the **exact same shared room** together!
- **Fill-in-the-Blank Out-Misery Gameplay:**
  - **85 Universal Prompts + 204 Uncensored Disaster Cards** across 5 packs.
  - Configurable **3 / 5 / 7 / 10-card private hands**, live prompt preview, anonymous card reveal, group voting, 1 free hand dump, custom inside-joke card studio, and Local Pass-and-Play mode.
- **Visual & Tactile Effects:**
  - HTML5 Canvas confetti storms & spark bursts (`fx.js`), screen shake on dramatic reveals, 3D card pop transitions, Web Audio synth SFX, and **native Android vibration haptics** (`VibrationEffect`).

---

## 🛠️ How to Build the APK

### Option A: Build Locally in Android Studio
1. Unzip `shit-happens-android-source.zip`.
2. Open **Android Studio** → **Open** → select the unzipped `shit-happens-android` folder.
3. Let Gradle sync finish (requires JDK 17).
4. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. Your APK will be at `app/build/outputs/apk/debug/app-debug.apk`. Install it on your and your friends' phones!

### Option B: Build the APK Automatically in the Cloud (GitHub Actions — No Android Studio Needed!)
1. Push the unzipped `shit-happens-android` folder to a GitHub repository.
2. Go to the **Actions** tab on GitHub — the included `.github/workflows/build-apk.yml` workflow will automatically compile the APK in ~2 minutes.
3. Download **`shit-happens-offline-debug-apk`** from the workflow's **Artifacts** section and install it on Android!
