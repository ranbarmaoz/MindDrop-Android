# Privacy and security

## Data handling

| Data | Local device | External service |
| --- | --- | --- |
| Task title, details, date, category, priority, status | App-private storage, scoped to account or guest | Optional sync to the configured Supabase project when signed in |
| Task runtime/audio and overlay state | Local | Not in normal task sync payload |
| Chat history and draft | Local WebView storage, account-scoped | Not sent to a hosted language model |
| Account email and session | Email/account metadata; tokens encrypted with Android Keystore-backed AES-GCM | Configured Supabase Auth; email verification |
| Local model | Downloaded to app-specific storage, verified before inference | Model file fetched from its pinned repository; download service receives normal network metadata |
| Dictation | Android's installed speech recognizer | May use a network recognizer, depending on device configuration |
| WhatsApp action | User-reviewed text handed to the selected app | WhatsApp handles recipient and sending under user control |
| Diagnostic events | Device-local timing/error journal, without task title/details | No automatic remote diagnostic upload in this implementation |

The app is local-first, not end-to-end encrypted. In particular, synchronized task titles/details are visible to the configured backend and its authorized administrators, and local tasks are stored in app-private preferences rather than encrypted individually. Delete/complete actions differ: removing a task synchronizes a deletion tombstone, while completion retains the task as done.

## Access control

The client configuration contains a Supabase **publishable** API key, which is designed to be present in a client application. It is not an elevated server credential. The security boundary is database row-level security plus authenticated session identity:

- `minddrop_tasks`: authenticated read/insert/update, all constrained to the signed-in user's ID; anonymous access revoked.
- `minddrop_releases`: authenticated read only; no public or client write access.
- The compatibility trigger preserves details from older clients and is not granted public execution.

See [schema.sql](../backend/schema.sql) and [preserve-details.sql](../backend/preserve-details.sql). Deployment owners should independently verify these policies on their live project, test with two accounts, review exposed tables/functions and configure Auth abuse prevention. Public source does not make task rows public.

## Device permissions

| Permission / integration | Why it is requested |
| --- | --- |
| Exact alarms | Schedule user-selected reminder times |
| Notifications and full-screen alarm intent | Present an alert and controls, subject to Android policy |
| Display over other apps | Persistent dismissible native reminder card |
| Foreground service, wake lock, vibration | Native alarm playback and presentation |
| Boot completed | Restore eligible scheduled reminders after reboot |
| Internet | Optional account sync, model download and update check |
| Request install packages | User-approved installation of verified updates |
| Speech recognizer and WhatsApp intents | Explicit user-requested handoff |

If a permission is not granted, use the app's diagnostics and settings; never assume a reminder was successfully delivered. The emergency quiet switch is available independently of task deletion.

## Security reporting

Please see [SECURITY.md](../SECURITY.md). Never put real reminder text, account details, access tokens or diagnostic exports containing identifying information in public issues. Use synthetic examples and redact logs and screenshots.
