# Developer guide

## Environment

- JDK 17, Gradle 8.13, Android SDK platforms 35 and 36; Build Tools 35.0.0.
- Android Gradle Plugin 8.13.2 and Kotlin plugin 2.3.21, pinned in the root build script.
- Android API 27+ and `arm64-v8a` for the current native runtime.
- Set `ANDROID_HOME` to a locally installed SDK, or import the project into Android Studio and select JDK 17.

```bash
git clone https://github.com/ranbarmaoz/MindDrop-Android.git
cd MindDrop-Android
sdkmanager "platforms;android-35" "platforms;android-36" "build-tools;35.0.0"
gradle --no-daemon :app:assembleDebug
```

No Gradle wrapper is committed; use the pinned Gradle version in CI or a local installation. The APK is generated at `app/build/outputs/apk/debug/app-debug.apk`.

For browser development, open the bundled `app/src/main/assets/index.html` using a local browser. This exercises presentation/preview storage, not the Android alarm or speech bridge. See the [UI test harness](../tests/ui-smoke.cjs) for a simulated native bridge.

## Optional account backend

Core capture and reminders can be used as a guest without an account. Independent deployments should provision their own Supabase project rather than using the maintained app's endpoint.

1. In a fresh project, execute [the schema](../backend/schema.sql) exactly once, then [the compatibility migration](../backend/preserve-details.sql). Review the SQL before running it.
2. Confirm email/password authentication and configure email verification redirects/SMTP appropriate to your deployment. The hosted service's default email delivery may be restricted; verify signup with a real intended recipient before launch.
3. Supply the project URL and **client publishable** key in `app/src/main/assets/cloud-config.json`:

   ```json
   {
     "url": "https://YOUR_PROJECT_REF.supabase.co",
     "apiKey": "sb_publishable_YOUR_CLIENT_KEY"
   }
   ```

   Use the real lowercase project reference. The app validates the endpoint format and key type. Never supply an elevated server key, database password or user credentials.

4. Verify that anonymous roles have no task access and that authenticated users may read/insert/update only their own task rows. Independently test with two accounts; no personal data should be shared between them.
5. Build again and test account creation, sign-in, guest import, sync, logout, offline recovery and account switching.

Backend setup is not required for guest operation, but a valid deployment configuration is needed for the account integration. Do not commit private credentials, signing keys, local.properties, task exports or screenshots containing user data.

## Optional local language model

The LiteRT-LM runtime is pinned to `com.google.ai.edge.litertlm:litertlm-android:0.16.1`. The app downloads the model on demand, over Wi-Fi, from the pinned [LiteRT Community model repository](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/tree/6e5c4f1e395deb959c494953478fa5cec4b8008f). It is 2,588,147,712 bytes, with additional free storage required (approximately 3.6 GB in total). The download is verified for size and SHA-256 in `LocalAi.kt`.

The model is not bundled in the APK. Inference uses the device CPU. The header switch disables inference; the deterministic parser and task queries continue working. Benchmark actual latency and Hebrew language quality on the intended hardware rather than assuming a fixed response time.

## Distribution and signing

- CI creates a **debug** APK. A distributable update must use the same application ID (`com.minddrop.reminder.v2`) and signing certificate as the intended installation, with a strictly higher `versionCode`.
- Keep signing credentials and private keys outside Git; do not upload them as CI artifacts. Android does not accept an update signed with a different certificate.
- For development on an isolated test device, use Android Studio or `adb install -r app/build/outputs/apk/debug/app-debug.apk` only when signature compatibility is known.
- To inspect a signed package, use Android SDK `apksigner verify --print-certs` and compare its certificate fingerprint to the intended distribution. Independently record the APK SHA-256 and version.

Current release metadata uses a database table with an intentionally small APK size constraint (5 MB). The current native runtime APK is substantially larger, so a new artifact delivery design is needed before relying on the in-app update channel. Until then, distribute only independently verified, correctly signed APKs through a controlled download and obtain Android's installation approval.

Continue with the [release checklist](testing-and-release.md).
