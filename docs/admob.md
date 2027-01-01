# AdMob banner — 1.9.1 (41)

App ID: `ca-app-pub-5491165047819615~8175807093`.
Banner unit: `ca-app-pub-5491165047819615/4676475395`.
These are public integration identifiers, not credentials.

## Rendering and consent

One native anchored-adaptive banner appears above the WebView's bottom navigation,
with an ad label and spacing. The actual navigation height is measured in CSS;
native code reports its ad height so content and status messages reserve room.
Ads collapse on load failure and are hidden on authentication, forms, private/group
chat, Settings and admin/report screens, and while the keyboard is visible.
The offline demo has no ads dependencies, initialization or network access.

Google UMP refreshes consent at launch and shows the configured form if required.
No advertising request or explicit Mobile Ads initialization is made until
`canRequestAds()` allows it. Settings exposes **Annonsval och integritet / Ad privacy
choices** when UMP requires a privacy options entry point. Opening it destroys the
existing ad so a subsequent ad request reflects the new choices.

Debuggable Android builds use Google's adaptive-banner test unit. Release builds
use the publisher's banner unit. No test-geography override or consent reset is
included in releases. Banner views are paused/resumed with Activity lifecycle and
destroyed on teardown; initialization is guarded against duplicate callbacks.

## Publisher setup before releasing ads

1. In AdMob **Privacy & messaging**, publish the European regulations message for
   this exact HängaGBG App ID; include Swedish and English. SDK configuration does
   not publish the account-side message.
2. In Google Play App content, declare that 1.9.1 **contains ads** and **uses the
   advertising ID**. Review Data safety for Google Mobile Ads SDK data collection
   (IP-derived approximate location, identifiers, interactions and diagnostics),
   alongside the app's existing Firebase/profile/chat data.
3. Publish the updated `docs/privacy.html` with the app release. Review it against
   the actual publisher configuration. Existing 1.9.0 does not contain AdMob.
4. Complete any AdMob app readiness and app-ads.txt verification shown in the
   publisher account. SDK integration alone does not approve ad serving.

References:
- https://developers.google.com/admob/android/quick-start
- https://developers.google.com/admob/android/banner
- https://developers.google.com/admob/android/privacy
- https://developers.google.com/admob/android/privacy/play-data-disclosure

## Verification

Run `node --test backend/test/*.mjs`. Tests execute the actual Java route-placement
policy, viewport/privacy-entry callbacks, offline packaging and existing account,
chat and event flows. GitHub builds both APK variants and the signed Play AAB.
A real device check of test ads, EEA consent, denial/reopening choices, keyboard,
rotation, back navigation and background/foreground transitions remains necessary
before production rollout. No live ad requests are made by the automated tests.

The native WebView asset allowlist also includes the local WebP meetup artwork.
