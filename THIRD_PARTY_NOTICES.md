# Third-party components

Third-party components retain their own licenses and usage terms. The project source does not override them.

| Component | Source | Notice |
| --- | --- | --- |
| Rubik font, including Hebrew | [Rubik](https://github.com/googlefonts/rubik) | SIL Open Font License 1.1; the existing [font license](app/src/main/assets/fonts/OFL.txt) is retained verbatim. |
| Android and Android Gradle tooling | [Android Developers](https://developer.android.com/) | Platform and tooling terms apply. |
| Kotlin | [Kotlin](https://kotlinlang.org/) | Consult upstream license and notice files. |
| LiteRT-LM Android 0.16.1 | [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) | Consult upstream runtime license and dependency notices. |
| Gemma 4 E2B model (optional download) | [Pinned LiteRT model card](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/tree/6e5c4f1e395deb959c494953478fa5cec4b8008f) | Model terms and upstream notices apply; weights are not distributed within this source repository or APK. |
| Supabase (optional service) | [Supabase](https://supabase.com/) | Separately configured service; comply with its applicable terms and privacy obligations. |
| Playwright (test only) | [Playwright](https://playwright.dev/) | Upstream test-tool license applies. |

Before public binary distribution, review licenses and notice obligations for all direct and transitive dependencies and package any required notices. No change to third-party attribution is intended.
