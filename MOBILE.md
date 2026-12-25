# Android and iPhone apps

The apps are the same web app packaged with Capacitor (package name `com.medtechle.globalproof`).
They talk to `https://global-proof.elcdt.com` (API and model files), so the site must be running first.

| | Where |
|---|---|
| Android project | `apps/web/android` |
| iPhone project | `apps/web/ios/App` |
| App settings | `apps/web/capacitor.config.json` |
| Automatic builds | `.github/workflows/android.yml`, `.github/workflows/ios.yml` |

## Android — getting the APK (no computer setup needed)

1. On GitHub open the `global-proof-app` repository → **Actions** → **Android app** → **Run workflow**.
2. When it finishes (about 10 minutes), open the run and download **global-proof-android-…** at the bottom.
3. Inside is the `.apk`. Send it to the phone and open it to install
   (Android asks once to allow installing apps from this source).

Without signing keys the workflow builds a **debug** APK: fine for testing and direct installation.

### Signed release (Google Play or official distribution)

Create a keystore once and keep it safe (losing it means the app can no longer be updated):

```bash
keytool -genkey -v -keystore global-proof-release.jks -alias globalproof -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 global-proof-release.jks > keystore.txt
```

In the repository: **Settings → Secrets and variables → Actions → New repository secret**, add:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | contents of `keystore.txt` |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `globalproof` |
| `ANDROID_KEY_PASSWORD` | the key password |

Then run the workflow again (or push a tag such as `v1.0.0`): it produces a signed `.apk` and an `.aab`
(the `.aab` is what Google Play asks for; a Play developer account costs a one-time 25 USD).

## iPhone

Building for iPhone needs a Mac with Xcode and an **Apple Developer account** (99 USD per year).

1. On the Mac: `npm ci`, then `npm run build -w @global-proof/i18n -w @global-proof/core`, then in `apps/web`:
   `npm run build:native && npx cap sync ios`.
2. `cd ios/App && pod install`, then open `apps/web/ios/App/App.xcworkspace` in Xcode and choose the team under **Signing & Capabilities**.
3. **Product → Archive**, then **Distribute App** to TestFlight / the App Store.

The **iOS app** workflow on GitHub checks on every tag that the iPhone project still builds.

## Notes

- Checking levels 1 and 2 runs on the phone; the grammar model (about 130 MB) downloads once on first use.
- After changing the web app, run `npm run build:native && npx cap sync` in `apps/web` (the workflows do this).
- The Back button (`apps/web/src/back.ts`, with `@capacitor/app`): it closes the open dialog or menu first, then goes
  one screen back (report → review → Home or the library); a running check asks before stopping; on Home a first Back
  shows a short message and a second one within 2 seconds closes the app. The browser's Back works the same way.
- The server must allow the app's origins (`https://localhost` for Android, `capacitor://localhost` for iPhone);
  this is the default of `CORS_ORIGINS` in `global-proof-api`.
