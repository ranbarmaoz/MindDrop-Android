# Testing and release readiness

## Automated checks

| Suite | Scope | Command |
| --- | --- | --- |
| Language parser | Relative/absolute dates, invalid/missing time, clarification, distinct reminders | `node --test tests/parser.test.cjs` |
| Model adapter | Model routing, validation and fallback | `node --test tests/ai.test.cjs` |
| Cleanup | Progress, skip, undo and review selection | `node --test tests/cleanup.test.cjs` |
| Conversation/query | Draft approval, categories, priorities, actual status counts and follow-ups | `node --test tests/smart.test.cjs` |
| JVM alarm policy | Timing, stale events, playback ownership, watchdog rules | See [README](../README.md#testing) |
| Mobile UI smoke | Hebrew chat, small viewport, keyboard, menus, confirmation, category transfers, deletion reassignment and mocked alarm actions | `node tests/ui-smoke.cjs` |
| Native build | Java/Kotlin/Android resource compilation | `gradle --no-daemon :app:assembleDebug` |

Set `TZ=Asia/Jerusalem` when running time-sensitive JavaScript tests. Install Playwright 1.62.1 and Chromium as described in the README. Set `UI_SCREENSHOTS` to a directory to collect browser screenshots of synthetic data.

For version 3.6-beta.1, [CI run 16](https://github.com/ranbarmaoz/MindDrop-Android/actions/runs/47178211370) completed successfully: 53 Node tests, the JVM policy suite, Android build and the browser UI smoke test. The native bridge used by browser tests is simulated. This is evidence of those checks only, not of physical Android acceptance.

## Physical Android acceptance

Run on an isolated test account with synthetic tasks. Record app version, Android version, device model, permission configuration, timestamps, expected reaction and observations.

| Scenario | Expected result | Status |
| --- | --- | --- |
| Fresh install | Permission explanation and usable navigation, even with missing optional grants | Device test required |
| Foreground reminder | Visible title/details, working controls and sound when permitted | Device test required |
| Background home screen | Notification and/or native floating card when allowed | Device test required |
| Locked screen | Native presentation when permitted; acknowledge/snooze after appropriate authentication | Device test required |
| Exact-alarm grant denied | Honest scheduling state; no false confirmation | Device test required |
| Overlay denied | In-app usable fallback and clear permission state | Device test required |
| Simultaneous reminders | Separate task identities; no duplicate playback owner | Device test required |
| Snooze and done | Current sound stops; retained acknowledged card remains dismissible | Device test required |
| Invisible/uncontrolled playback | Watchdog stops audio within its configured bounds | Device test required |
| Global quiet | All MindDrop sound, vibration and presentation stop; no old events replay on resume | Device test required |
| Reboot/unlock | Eligible future requests restored; stale events not replayed indefinitely | Device test required |
| Work/home/Shabbat view | Explicitly set alarms are unaffected by view filters | Device test required |
| Category move/delete | IDs, details, dates, completion status and alarm state preserved | Device test required |
| Offline account sync | Local work continues; pending revisions synchronize after reconnect | Device test required |
| Account switch/logout | Previous account content/alarms not surfaced in the new account | Device test required |
| Local model | Download, checksum, heat/memory/latency, switch off, deterministic fallback | Device test required |
| Signed upgrade | Correct update over existing app without data removal; invalid signature rejected | Device test required |

Never treat manufacturer battery settings, Do Not Disturb, system volume, force-stop or power loss as behavior that the app can override. Test the intended devices, including HyperOS when relevant.

## Release checklist

- [ ] Review source changes and public credential/PII exposure, including new screenshots and artifacts.
- [ ] Increase app version code/name as needed.
- [ ] Pass Node tests, JVM policy tests, UI smoke and Android build.
- [ ] Record physical-device acceptance results; document limitations.
- [ ] Sign with the intended existing certificate in a secure environment and verify package, digest and certificate.
- [ ] Test a real upgrade with synthetic data, preserving existing tasks.
- [ ] Publish release notes and a validated artifact only when packaging/distribution is ready.
- [ ] Retain the previous verified build and a recovery plan.

Do not replace an installed signed APK with an arbitrary CI debug artifact. The legacy in-app update table remains capped at 5 MB; version 3.9.1 introduces the private Storage-backed channel (50 MB maximum). Verify oversized/truncated/modified downloads, signature mismatch, signed-in access, progress, install approval and preservation of local data before relying on upgrades. An installed version older than 3.9.1 requires a manual bootstrap APK.


## Public installer URL

[https://is.gd/minddrop](https://is.gd/minddrop) targets the read-only `minddrop-download` Edge Function (source in `backend/functions/minddrop-download/index.ts`). It reads only the newest published update metadata, validates its fixed object path and issues a short-lived signed link to that APK. No client-selected file path or user data is exposed. When a new verified release row is published, the permanent download URL automatically serves it. Keep the Storage bucket private and never publish an unverified or differently signed build. Test the public URL against the APK SHA-256 after each release.
