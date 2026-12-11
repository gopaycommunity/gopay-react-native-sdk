# GoPay React Native SDK

npm package `@gopaycz/gopay-react-native-sdk`: an Expo module that wraps the native GoPay SDKs
for GoPay Payments 4.0. TypeScript in `src/` (compiled to `build/`), Swift in `ios/`, Kotlin in
`android/`, module config in `expo-module.config.json`, and an example development build in
`example/` that takes the package from the repository root. New Architecture only.

## Wraps the native SDKs (IMPORTANT)

The bridge adds no payment logic of its own; it exposes the native SDKs:

- iOS `../gp-gw-ios-sdk`, linked through `spm_dependency` in `ios/GopayReactNativeSDK.podspec`
  (`exactVersion`, product `GopaySDK`, from the GitHub mirror `gopaycommunity/gopay-ios-sdk`).
- Android `../gp-gw-android-sdk`, linked as `cz.gopay:sdk` from Maven Central in
  `android/build.gradle`, with the Compose compiler plugin and Compose BOM in the module.
- The native SDK version is in one place: `gopayNativeSdkVersion` in `package.json`, read by
  both the podspec and `build.gradle`. Raise it there when a new native SDK is released.

Rules:

- **API parity:** JS names and shapes follow the native API, which is the same on both
  platforms (`GopaySDK.version`, not `getSdkVersion`). Where the platforms differ (seconds on
  iOS vs. milliseconds on Android, async vs. sync), the bridge hides it: JS uses milliseconds and
  Promises.
- **Error codes are a shared contract** (`AUTH_*`, `PAYMENT_*`, …) of both native SDKs. Never
  add a code only in React Native; a new code is agreed into the contract of both SDKs first.
- **No card data crosses the bridge.** Card number, CVV, expiry, BIN and the public key stay
  native. Only the JWE and the card metadata go to JS; `payment_secret` only goes in when a
  session starts and is never logged.
  The card form view follows the same rule: no prop, event or function writes into the form or
  reads from it, not even for tests or the example (no `devFill`). Out of the form come only its
  height, its overall validity and the submit flag (`onSubmitAttemptedChange`), nothing else.
  The card is typed by hand. JWE is never logged; the example shows only its length and parts.

## How the bridge works

- **Errors as data.** Every native function that can fail returns an envelope, `{ result }` or
  `{ error: { code, message, httpStatus?, chargeState?, gatewayError? } }`; `unwrap` in `src/envelope.ts` throws
  `GopayError` from it. Never `reject` a native SDK error: Expo's reject carries only a code and a message.
  Anything that is not a native SDK error is rethrown and reaches JS as a plain Expo error, never as a
  `GopayError`.
- **Sessions are handles.** JS keeps no native object, only per `paymentId` a count of the handles it gave out
  and of the starts and gets still asking the native SDK (`src/sessions.ts`, its header comment). The `session*`
  native functions look the session up in the native SDK and answer `AUTH_013` when it is gone; `sessionClose` of
  a missing session does nothing. A handle's `close()` calls `sessionClose` only for the last open handle, and
  only when no start or get is asking (the last of them closes it then, unless it got a handle); a closed handle
  answers `AUTH_013` in JS. A start or get waits for a running close, and asks again when
  `closeAllPaymentSessions` overlapped it. `startPaymentSession` asks `hasPaymentSession` first and returns a
  handle without a native start when the session exists; `AUTH_012` from a racing start also becomes a handle.
  That is one of three places JS differs from native on purpose. The second is `formId`, required in JS for the card
  form and its three calls, where the native SDKs take `nil` for the form that was active last. The third is
  `handle3dsVerification`, which natively runs on a closed session too: the bridge has only the sessions the native
  SDK keeps, so a closed handle and a session that is gone answer `AUTH_013`. Race tests answer each native call
  in a step of its own, in both orders; `src/__tests__/sessions.model.test.ts` runs seeded random interleavings
  against a model of the native registry and checks the invariants in its header. Keep that model true to the
  native SDKs.
- **Callbacks are module events, paired by id.** Expo functions take no JS function, so `onStateChange`,
  `onActionRequired` and `errorCallback` are events (`onChargeStateChange`, `onChargeActionRequired`,
  `onGopayError`, internal names; `src/callbacks.ts`). JS makes up an id for each `awaitChargeState` call and each
  `initialize` with an `errorCallback` (a prefix drawn per JS context, so that after a reload an old native call
  never matches a new id), passes it to native, and native sends it back in every event; JS listens only during the
  call and drops events of other ids. Native sends an event only for a callback JS has. Expo does not order an event
  against a function's answer, so `sessionAwaitChargeState` answers `{ result | error, events }` with the number of
  events it sent, and JS settles the call once that many arrived. A callback that throws is caught and logged with
  `console.error`; the wait goes on as native runs it. `errorCallback` keeps the callbacks of the last successful
  `initialize` and of failed ones after it (Android reports a failed `initialize` to the new config's callback and
  keeps the old one), as the native SDKs do; both native SDKs compare the connection, not the callback, so a new
  callback per `initialize` never closes a session.
- **Before `initialize`** the Android bridge checks `GopaySDK.isInitialized()` and answers as iOS does (no session,
  nothing to close) instead of the native `CONFIG_001`.
- **The card form is hosted, not copied.** `PaymentCardForm` (`src/PaymentCardForm.tsx`) renders the view
  that `View(...)` registers in the one native module: `ios/PaymentCardFormView.swift` puts the SDK's SwiftUI
  `PaymentCardForm` in a `UIHostingController` that is a child of the nearest view controller (moved when that
  changes), at least a point high (SwiftUI lays out nothing without area; that point is transparent while React
  Native gives a height of 0) and clipping the form below in the hosting view, never in the `ExpoView`, whose
  clipping, shadow and outline React Native manages; `PaymentCardFormView.kt` puts the SDK's Compose
  `PaymentCardForm` in a `ComposeView` that uses the lifecycle and saved state owners of its window (the Activity's
  or the dialog's) and sets none. Where Compose would throw (no owner above the view, or no lifecycle owner above
  the child of `android.R.id.content`, where Compose creates the window recomposer), the form is left out with one sentence in the debug log. No field, validator or look of the form
  lives here: the props go to the native `PaymentCardForm` under their own names, the theme mapper
  (`PaymentCardFormProps.swift`, `PaymentCardFormProps.kt`) sets only the keys JS sent and fills in no default, and
  a prop JS leaves out is not passed (the views then use the SDK's default theme and their own copies of the SDK's
  defaults for `validation` and `allowsAutofill`, `hidden` and `false`, which the native SDKs give no way to read:
  keep them equal to the SDK's). The theme numbers have the limits of `PAYMENT_CARD_FORM_THEME_LIMITS`, checked in
  JS and again in both mappers, and `src/__tests__/cardFormMappers.test.ts` holds both mappers to the keys and
  limits of JS. A new prop goes into the same SwiftUI view or Compose call, so the card stays; never key the form by
  a prop. `src/cardForm.ts` drops a theme key or prop the form cannot use, with a warning in development, before it
  crosses, and so does an incomplete entry of `GopayConfig.customLocales`, which the native configs turn into
  `GopayLocaleStrings` with the mapper of `localeStrings`. The native view measures the form at the width React
  Native gives, never at a width of 0 (the parent gives the width; the component warns in development) and on
  Android against an unbounded height and never while the `ComposeView` has no window, which throws. It reports the
  height through the internal event `onFormHeightChange`; the component applies it unless `style` sets a height. The
  internal events `onFormValidityChange` (only changes) and `onFormSubmitAttemptedChange` (only while JS sets
  `submitAttempted`; the view holds the value it reported until JS answers with its number in the internal prop
  `submitAttemptedAck`, then the value JS sent is the flag again) carry one boolean each. Registration, the wipe on
  unmount, the `false` of the form registered under `formId` leaving the window (a form another one under the same
  id replaced reports nothing, on both platforms; the bridge adds nothing) and `FLAG_SECURE` are the native form's
  own.
- **Keyboard, focus and direction of the card form** (README "Keyboard, focus and accessibility"). On iOS the view
  answers `reactUpdateResponderOffsetForScrollView:` from the responder chain (the form's `UITextField` does not), so
  a `ScrollView` with `automaticallyAdjustKeyboardInsets` keeps the focused field above the keyboard: it writes the
  field's place, never its content, into React Native's `firstResponderFocus`, or the field into
  `firstResponderViewOutsideScrollView` when it is outside that scroll view, by KVC. The selector and both keys are
  React Native internals, so each write sits behind `responds(to:)`; check them when React Native is raised. The iOS
  view passes React Native's `semanticContentAttribute` to the form as SwiftUI `layoutDirection`, which SwiftUI does
  not read by itself; on Android Compose follows the view's direction. On Android a form that leaves the window with
  the focus lets it go: the window root blocks its descendants until the parent reports that no view took the focus
  (a one-off global focus listener restores it, a `post` on the next turn of the main loop is the fallback and closes
  the keyboard if no field has the focus by then), so no `TextInput` takes the focus, while one mounted in the same
  batch with `autoFocus` still can. `Keyboard.dismiss()` does not reach the form on either platform; the bridge adds
  no focus API and no focus event (they would carry nothing of the fields anyway). The example's `keyboard checkout`
  screen (`example/KeyboardCheckout.tsx`) is the place to check all of it by hand.
- **Models** are converted by hand on both sides (`bridged` in Swift, `Bridged.kt`), with the native property
  names, enums as their raw values and no entry for a null. `PaymentDetails.paymentSecret` never crosses.
- **Wallets.** `isWalletAvailable` is the native device check outside an envelope: the native SDKs report no error
  from it and answer `false` where the device cannot tell, so it never rejects with a `GopayError`.
  `chargeWithWallet` passes no Activity and no `browserData`; the native SDK finds the screen and derives the data.
  The config plugin `app.plugin.js` writes only the Apple Pay entitlement `com.apple.developer.in-app-payments` from
  `merchantIdentifier`; it writes nothing for Android and is no run-once plugin.
- `GOPAY_ERROR_CODES` in `src/GopayError.ts` is compared with `sdk/docs/ERROR_CODES.md` of both native repos
  when they are checked out next to this one; otherwise (CI) that test is skipped.

## Native SDK differences the bridge works around or documents

The ticket that raises `gopayNativeSdkVersion` goes through this list and removes from RN what the new native
version closed: the workaround in the bridge and the sentence in the README. The codes are those of the
coordination's backlog.

- **R2** Starting a payment session that already exists answers `AUTH_012` on both platforms (since 3.2.0 before
  the token request, unless two starts race), and the native SDKs do not return the existing session. JS asks
  `hasPaymentSession` first and turns an `AUTH_012` of a racing start into a handle (`src/sessions.ts`, README
  "Starting the same payment twice"). Both stay for good: JS deliberately returns a handle where native throws.
- Before `initialize` the Android SDK answers `CONFIG_001` where iOS has an empty registry. The Android bridge checks
  `GopaySDK.isInitialized()` and answers as iOS (`sdkOrNull` in `GopayReactNativeSDKModule.kt`). Remove once Android
  answers as iOS.
- A `redirectUrl` of `handle3dsVerification` that is no address answers `PAYMENT_010` on both, but the rules differ:
  Android refuses a string that does not start with `http://` or `https://`, iOS a `URL` whose scheme is neither
  (`https:host` passes there). The iOS bridge judges the string by Android's rule and hands the SDK a URL without a
  scheme for what Android would refuse and for a string that is no `URL` (`challengeUrl` in
  `Bridged.swift`), so the error is the SDK's own and reaches `errorCallback` as on Android; the
  bridge throws no code itself. One case stays apart: a string that starts with `http(s)://` and that `URL(string:)`
  does not take is refused on iOS at once, as in the iOS SDK alone, while Android hands it to its WebView. Remove
  once the iOS SDK takes the string or applies the same rule.
- In a minified (R8) release build with `debuggable true` the Android SDK 3.2.0 answers `isWalletAvailable` `false`
  (`Cannot serialize Kotlin type …GooglePayHelper$IsReadyToPayRequest`). The bridge adds nothing; the README says it
  under "Setting up Google Pay". Remove the sentence once the Android SDK fixes it.
- The bridge always sends `requestTimeoutMs`, 30000 unless the app sets it (`toNativeConfig` in `src/GopaySDK.ts`),
  on purpose, although both native defaults are 30 s since 3.2.0. Keep it: it pins one value on both platforms.

## Conventions

- Conventional commits checked by Husky + commitlint (`commitlint` in `package.json`, same
  rules as the native repos): a Jira reference `GPMOB-` is required, e.g.
  `feat: expose the native SDK version GPMOB-162`.
- Branches `feat/GPMOB-<n>-<slug>` from `master`. Bitbucket Pipelines runs lint, typecheck,
  tests, the package build, a build of the Android example and the SonarCloud analysis on
  every pull request and on `master` (a pull request builds the example only when it touches
  native or example files or one of the JS sources the bridge tests read: `src/models.ts`,
  `src/cardForm.ts`, `src/envelope.ts`, `src/GopayError.ts`), and mirrors `master` to GitHub
  `gopaycommunity/gopay-react-native-sdk` after they pass. iOS is not built there.
- **Releases.** `@gopaycz/gopay-react-native-sdk` is public on npm since 1.0.0. A release is one manual step
  `release` on the `master` pipeline, as in the native SDKs: semantic-release (`release.config.js`) tags `X.Y.Z`,
  writes `CHANGELOG.md` and the version into `package.json` and `package-lock.json`. `Sync release to GitHub` pushes
  only that release commit and the tag alone (`scripts/publish-wait.sh`) and waits for
  `.github/workflows/npm-publish.yml` on the mirror, which publishes the packed `.tgz` with trusted publishing (OIDC,
  environment `npm`, armed by the variable `GOPAY_NPM_PUBLISH`). Never add an npm token, never publish from a
  machine. The package version is independent of `gopayNativeSdkVersion`; the README "Status" names the native
  version and `src/__tests__/readme.test.ts` keeps it equal.
- **The commit type decides the public version.** Every `feat` (minor), `fix` and `perf` (patch) and every
  `BREAKING CHANGE` (major) on `master` goes out to npm as a new version with the next `release`; `test`, `ci`,
  `refactor`, `docs`, `chore` and `build` release nothing. Pick the type by what an app that uses the package gets,
  not by the size of the change: tests, pipeline and documentation work must not be a `fix`.
- Supported Expo: 58 (recommended) and 57 (minimum), i.e. the current one and one back. The
  package's devDependencies use the same React Native version as `example/`; mismatched
  versions break the Metro bundle.
- `example/ios` and `example/android` are generated by `npx expo prebuild` and not checked in.

## Verifying locally

```bash
npm install && npm run lint && npm run typecheck && npm test
cd example && npm install && LANG=en_US.UTF-8 npx expo prebuild --clean
npx expo run:ios      # or run:android; add --configuration Release / --variant release
```

`pod install` fails without a UTF-8 `LANG`. `npm pack` must contain only `build/`, `src/`,
`ios/`, `android/build.gradle`, `android/src/main`, `expo-module.config.json` and
`app.plugin.js` (plus `package.json`, `README.md`, `LICENSE`). `CHANGELOG.md`, `release.config.js` and `scripts/`
are not part of it.
