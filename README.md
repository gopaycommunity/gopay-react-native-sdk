# GoPay React Native SDK (`@gopaycz/gopay-react-native-sdk`)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

React Native SDK for charging GoPay payments from a mobile app, for the GoPay Payments 4.0 API:
[API documentation](https://api-docs.gopay.com/en/api),
[OpenAPI specification](https://api-docs.gopay.com/spec/en/payments.yaml).

## Contents

- [Status](#status)
- [Requirements](#requirements)
- [Installation](#installation)
- [How it works](#how-it-works)
- [Your backend](#your-backend)
- [Quick start](#quick-start)
- [API overview](#api-overview)
- [Card form](#card-form)
- [Paying by card](#paying-by-card)
- [3DS](#3ds)
- [Paying with a wallet](#paying-with-a-wallet)
- [QR payment](#qr-payment)
- [Errors](#errors)
- [Environments](#environments)
- [Testing on the sandbox](#testing-on-the-sandbox)
- [Security: what your app must do](#security-what-your-app-must-do)
- [API reference](#api-reference)
- [Running the example app](#running-the-example-app)
- [Development](#development)
- [License](#license)

## Status

Released on npm as [`@gopaycz/gopay-react-native-sdk`](https://www.npmjs.com/package/@gopaycz/gopay-react-native-sdk).
The package is an [Expo module](https://docs.expo.dev/modules/overview/) that wraps the native
[iOS SDK](https://github.com/gopaycommunity/gopay-ios-sdk) and
[Android SDK](https://github.com/gopaycommunity/gopay-android-sdk) (both 3.2.0). It configures the SDK, runs
payment sessions (reading the payment, its outcome, the charge and the QR payment details), hosts the native card
form with its theme, languages and validation, which turns the card into a JWE, charges a card (a JWE or a card
token) with 3DS, and pays with the device's wallet, Apple Pay or Google Pay.

The package has a version of its own, independent of the native SDKs: the native version it stands on is the one in
brackets above (`gopayNativeSdkVersion` in `package.json`), and [`CHANGELOG.md`](CHANGELOG.md) says when it changed.

---

## Requirements

- **Expo SDK 58** (recommended) or **57** (minimum), New Architecture only.
- A [development build](https://docs.expo.dev/develop/development-builds/introduction/). The package has native
  code, so it does not run in Expo Go.
- **iOS** 16.4 or later. The native SDK comes through Swift Package Manager, which CocoaPods resolves during
  `pod install`; `use_frameworks!` is not required.
- **Android** 7.0 (API 24) or later. The native SDK comes from Maven Central (`cz.gopay:sdk`).

### Which versions the package supports

The package supports the current Expo SDK and the one before it, now 58 and 57. Its platform minimums, iOS 16.4 and
Android API 24, are the defaults of the Expo 57 and 58 templates, so a default Expo app needs no setting for them;
the package's config plugin sets only the Apple Pay entitlement (see [Setting up Apple Pay](#setting-up-apple-pay)).
When a new Expo SDK comes out, the package moves on with it: the oldest Expo SDK is dropped, and the minimums rise
to those of the oldest one still supported. Such a release is a breaking change of the package and gets a new major
version.

An app whose own minimum is lower than the package's does not build with it:

- **iOS:** `pod install` leaves out every pod that needs a newer iOS and says so for each, this package among them:
  `[Expo] @gopaycz/gopay-react-native-sdk was not linked: requires iOS 16.4 but app targets 15.1`. On Expo 58 and 57
  Expo's own pods need iOS 16.4 too, so `pod install` fails there before the package matters; where only the package
  is left out, the app fails at start, where it cannot find the native module.
- **Android:** the build stops at the manifests, `Manifest merger failed : uses-sdk:minSdkVersion 23 cannot be
  smaller than version 24 declared in library [:gopaycz-gopay-react-native-sdk]`.

Raise the app's minimum, in an Expo app with
[`expo-build-properties`](https://docs.expo.dev/versions/latest/sdk/build-properties/) and a new prebuild:

```json
{
  "expo": {
    "plugins": [
      ["expo-build-properties", { "ios": { "deploymentTarget": "16.4" }, "android": { "minSdkVersion": 24 } }]
    ]
  }
}
```

In an app without prebuild, set `platform :ios, '16.4'` in `ios/Podfile` and `minSdkVersion = 24` in
`android/build.gradle`.

---

## Installation

In an Expo app, add the package and build the app again; Expo's autolinking finds the native module, and nothing has
to be added to `app.json` unless the app pays with Apple Pay (see [Setting up Apple Pay](#setting-up-apple-pay)):

```bash
npx expo install @gopaycz/gopay-react-native-sdk
npx expo prebuild
npx expo run:ios      # or run:android
```

### In an app without Expo (React Native Community CLI)

The package is an Expo module, so the app needs Expo's module system first. `install-expo-modules` adds it to an
existing React Native app; then install the package and the pods:

```bash
npx install-expo-modules@latest
npm install @gopaycz/gopay-react-native-sdk
cd ios && pod install
```

Nothing of the package itself needs a manual step. `install-expo-modules`, though, has not caught up with the
React Native 0.88 template (checked with `install-expo-modules` 0.18.3, React Native 0.88.1 and Expo 58), and four
places of the app need a change by hand after it; a later version of the tool may make them itself:

1. **`ios/<App>/AppDelegate.swift`** now extends `ExpoAppDelegate`, so its
   `application(_:didFinishLaunchingWithOptions:)` needs `override`, and should return what `super` returns. Without
   it the app does not compile.
2. **`ios/<App>/SceneDelegate.swift`** starts React Native itself and must start it with Expo's factory: add
   `internal import Expo`, extend `ExpoReactNativeFactoryDelegate` in place of
   `RCTDefaultReactNativeFactoryDelegate`, and create `ExpoReactNativeFactory(delegate: self)` in place of
   `RCTReactNativeFactory(delegate: self)`. Without it the app builds and shows an empty screen: no Expo module is
   there (`Cannot read property 'EventEmitter' of undefined`).
3. **The Xcode build phase "Bundle React Native code and images"** looks up the Expo CLI with
   `require.resolve('@expo/cli')`, which does not find it in Expo 58. Use
   `require.resolve('@expo/cli', { paths: [require.resolve('expo/package.json')] })`. Without it a Release build
   fails where it bundles the JavaScript.
4. **`android/app/build.gradle`** has the same lookup in `cliFile`, and needs the same change for the same reason.

`install-expo-modules` also sets the iOS deployment target to 16.4 and asks before it does; in a script, pass
`--non-interactive`.

---

## How it works

The checkout follows the same six steps as GoPay's checkout on the web
([Checkout integration, Flow](https://api-docs.gopay.com/en/docs/04-checkout-integration.md)), whichever way the
customer pays:

1. Your server creates the payment with `POST /eshops/{goid}/payments`, under a merchant access token with the
   `payment:write` scope (see [Your backend](#your-backend)).
2. Your server hands the payment's `id` and `payment_secret` to the app, with the `callback.return_url` it created
   the payment with.
3. The app attaches the payment to the SDK: `GopaySDK.startPaymentSession({ paymentId, paymentSecret })`.
4. The customer pays with a new card in `PaymentCardForm`, with a saved card (a card token from your server) or with
   Apple Pay or Google Pay.
5. The SDK charges the payment (`chargeWithEncryptedCard`, `chargeWithCardToken` or `chargeWithWallet`), and
   `awaitChargeState` runs the 3-D Secure step when the card's issuer asks for one.
6. The app reads the outcome from the SDK (`awaitChargeState`, `getPaymentOutcome`) for the screen the customer
   sees. Your server reacts to the `payments.*` event GoPay delivers as a webhook, which is the authoritative signal,
   and reads the payment with `GET /payments/{id}`.

```
When the checkout opens:

┌──────────┐  1. "a payment, please"             ┌──────────────┐  POST /eshops/{goid}/payments  ┌───────┐
│ Your app │ ──────────────────────────────────▶ │ Your backend │ ─────────────────────────────▶ │ GoPay │
│          │ ◀────────────────────────────────── │              │ ◀───────────────────────────── │       │
└──────────┘  2. id, payment_secret, return_url  └──────────────┘    id, payment_secret          └───────┘
     │
     │ 3. GopaySDK.startPaymentSession({ paymentId, paymentSecret })
     ▼
┌────────────────────────────────────────────────────────────────┐
│ PaymentSession                                                 │
└────────────────────────────────────────────────────────────────┘

When the customer pays:

┌────────────────────────────────────────────────────────────────┐
│ PaymentSession → 4., 5. chargeWithEncryptedCard,               │
│                         chargeWithCardToken or chargeWithWallet│
│                         then awaitChargeState (3-D Secure)     │
│                → 6.     getPaymentOutcome, close               │
└────────────────────────────────────────────────────────────────┘

GoPay ── payments.* webhook ──▶ Your backend ── GET /payments/{id} ──▶ GoPay
```

Create the payment and start its session when the checkout opens, not when the customer taps Pay: the SDK then has
the payment ready before the customer pays, for a card and for a wallet button alike. Creating a payment needs the
merchant's credentials and happens on your server only; the package cannot create payments and never sees the client
secret. The example app has a `MerchantBackendSimulator` that fakes this server so that the demo runs on its own; do
not ship it.

## Your backend

The SDK charges a payment your server has created and settles nothing on its own. What your server does, as the
GoPay guide describes it ([Security and credentials](https://api-docs.gopay.com/en/docs/01-security.md),
[Payment states and lifecycle](https://api-docs.gopay.com/en/docs/02-payment-lifecycle.md),
[Saved cards](https://api-docs.gopay.com/en/docs/05-saved-cards.md),
[Events and webhooks](https://api-docs.gopay.com/en/docs/12-events-and-webhooks.md)). The paths are relative to the
gateway, `https://gw.sandbox.gopay.com/gp-gw/api/4.0/` on the sandbox and `https://gate.gopay.com/gp-gw/api/4.0/`
in production (see [Environments](#environments)), the same gateway the app talks to. A payment exists only on the
gateway it was created on.

1. **Get a merchant access token** with `POST /oauth2/token`: your `client_id:client_secret` as HTTP Basic and a form
   body with `grant_type=client_credentials` and the scopes you need, `payment:write` and `payment:read`, plus
   `card:write` to save cards. The token is a JWT valid for fifteen minutes; read its `exp` to renew it in time.
2. **Create the payment** with `POST /eshops/{goid}/payments`, under that token. The body needs `amount`,
   `currency`, `order_number`, `customer` and `callback`. `amount` is an integer in the currency's minor unit:
   100.00 CZK is `10000`.
3. **Set `callback.return_url`.** It is required: an absolute `http` or `https` URL with a host, at most 512
   characters, without a fragment (`#…`) and with nothing confidential in it. The SDK closes its 3-D Secure screen
   when the challenge comes back to this address, so it does not have to serve anything to the app. A merchant
   without a website creates the payment with `https://gopay.com/sdk/charge-return`, which the package exposes as
   `GopaySDK.chargeReturnUrl`: the SDK closes its screen on it and never loads it. `callback.notification_url` is
   optional and gets a simpler notification of its own; see the GoPay guide.
4. **Give the app `id`, `payment_secret` and the `callback.return_url`** over your own authenticated HTTPS channel,
   nothing else. `id` is what the SDK calls `paymentId`. The app passes the first two to `startPaymentSession` and
   the return URL to `awaitChargeState` or `handle3dsVerification`; the gateway no longer sends `return_url` with the
   charge, so the app gets it only from you. According to the GoPay guide, `payment_secret` must not be stored,
   logged or put in a URL.
5. **Settle the payment on the server.** What the app reports is not proof of payment. GoPay delivers `payments.*`
   events (`payments.paid`, `payments.canceled`, `payments.timeouted`) as webhooks to the notification endpoint it
   configures for your eshop. An event carries only identifiers, so read the payment with `GET /payments/{id}` and
   fulfil the order once your server has found it paid. The GoPay guide treats the webhook as the authoritative
   signal. A payment nobody charges times out, after one hour by default.
6. **Save a card, if you need to,** by exchanging the JWE from the card form for a permanent token with
   `POST /cards/tokens` (scope `card:write`); the app charges it later with `chargeWithCardToken`. Tokenization is
   off until GoPay enables it for you through `integration@gopay.com`. A JWE is single-use: it pays one charge or
   makes one token, not both. A card paid with Apple Pay or Google Pay cannot be saved.

**The keys of the app.** `clientId` and `shareableKey` come from GoPay with your merchant account: the same
`client_id` your server uses, and the `shareable_key` paired with it. Both are safe to ship in the app: they reach
only the gateway's public endpoints and cannot charge on their own. The client secret is not. It stays on your
server, out of the app, its JavaScript bundle and version control. (The example app carries one only because it has
no server of its own, see [Running the example app](#running-the-example-app).)

The app can read the outcome too, with `getPaymentOutcome()`: after it comes back to the foreground during a payment,
or after a charge call ended with a network error. That is for the screen the customer sees; what your server learns
from the webhook and `GET /payments/{id}` settles the order.

One payment is paid one way: in the app with the SDK, or on GoPay's hosted gateway, the address in the payment's
`gw_url` (`gatewayUrl` in `PaymentDetails`). GoPay advises against mixing the two on the same payment. Do not charge
from the SDK a payment the customer has opened on the hosted gateway, and do not send them there with a payment the
SDK is charging. To offer the other way, create a new payment.

## Quick start

From the installed package to the first payment on the sandbox. Your backend creates the payment when the checkout
opens and hands the app its `id`, `payment_secret` and return URL; the calls it makes are in
[Your backend](#your-backend).

### 1. Keys

`clientId` and `shareableKey` of your sandbox merchant come from GoPay. Keep them out of version control; in an Expo
app, for example, as `EXPO_PUBLIC_GOPAY_CLIENT_ID` and `EXPO_PUBLIC_GOPAY_SHAREABLE_KEY` in `.env.local`, which the
Expo template's `.gitignore` leaves out. Expo writes `EXPO_PUBLIC_` variables into the JavaScript bundle when it
builds the app, which is fine for these two keys and never for the client secret.

### 2. The checkout screen

One file with the whole of a card payment: `initialize` once when the app starts, the payment's session started
when the screen opens, the card form, the pay button, the charge, the 3-D Secure step and the result.

```tsx
import { useEffect, useState } from 'react';
import { Button, KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import {
  GopayError,
  GopaySDK,
  PaymentCardForm,
  type PaymentSession,
} from '@gopaycz/gopay-react-native-sdk';

// Once, when the app starts. The two keys are safe to ship in the app; the client secret is not.
GopaySDK.initialize({
  environment: 'sandbox',
  clientId: process.env.EXPO_PUBLIC_GOPAY_CLIENT_ID,
  shareableKey: process.env.EXPO_PUBLIC_GOPAY_SHAREABLE_KEY,
  debugLoggingEnabled: __DEV__, // the native SDKs' debug output, in development builds only
});

const FORM_ID = 'checkout';

type CheckoutProps = {
  // From your backend, which created the payment when the checkout opened.
  paymentId: string;
  paymentSecret: string;
  returnUrl: string; // the payment's callback.return_url
};

export function Checkout({ paymentId, paymentSecret, returnUrl }: CheckoutProps) {
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [cardValid, setCardValid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [undecided, setUndecided] = useState(false); // a charge may exist: no second one
  const [status, setStatus] = useState('');

  // The session starts when the checkout opens, not when the customer taps Pay, and its handle
  // closes when the checkout leaves.
  useEffect(() => {
    let started: PaymentSession | undefined;
    let left = false;
    GopaySDK.startPaymentSession({ paymentId, paymentSecret })
      .then((handle) => {
        started = handle;
        if (left) closeQuietly(handle);
        else setSession(handle);
      })
      .catch((error) => {
        console.warn('GoPay session did not start', codeOf(error)); // the code is for your log
        if (!left) setStatus('The payment could not start');
      });
    return () => {
      left = true;
      if (started) closeQuietly(started);
    };
  }, [paymentId, paymentSecret]);

  async function run(step: (session: PaymentSession) => Promise<string>) {
    if (!session || busy) return;
    setBusy(true);
    try {
      setStatus(await step(session));
    } finally {
      setBusy(false);
    }
  }

  async function charge(session: PaymentSession): Promise<string> {
    let jwe: string;
    try {
      // The card in the form, encrypted into a JWE; the card itself never reaches JS.
      jwe = await GopaySDK.submitCardForm(FORM_ID);
    } catch (error) {
      if (codeOf(error) === 'VALIDATION_008') return 'Enter the card';
      if (codeOf(error) === 'VALIDATION_007') return 'Check the card details';
      return 'Could not reach GoPay, try again'; // the card stays in the form
    }
    try {
      await session.chargeWithEncryptedCard(jwe);
      // Polls the charge and runs the 3-D Secure step when the card's issuer asks for one.
      await session.awaitChargeState({ returnUrl });
    } catch (error) {
      // PAYMENT_006 declined, PAYMENT_007 not decided within 30 s, PAYMENT_011 3-D Secure closed,
      // NETWORK_* no answer: the outcome says where the payment stands.
      console.warn('GoPay charge did not complete', codeOf(error));
    }
    return readOutcome(session);
  }

  // After an undecided outcome: opens a closed 3-D Secure step again and waits for the decision.
  async function checkAgain(session: PaymentSession): Promise<string> {
    try {
      const { state, action } = await session.getChargeState();
      if (state === 'ACTION_REQUIRED' && action?.redirectUrl) {
        await session.handle3dsVerification({ redirectUrl: action.redirectUrl, returnUrl });
      }
      await session.awaitChargeState({ threeDSMode: 'manual', returnUrl }); // opens nothing itself
    } catch (error) {
      console.warn('GoPay check did not complete', codeOf(error));
    }
    return readOutcome(session);
  }

  async function readOutcome(session: PaymentSession): Promise<string> {
    try {
      const { outcome, payment } = await session.getPaymentOutcome();
      setUndecided(outcome === 'UNDECIDED');
      switch (outcome) {
        case 'PAID':
          await finish(session); // the payment is over; your backend settles the order
          return 'Paid';
        case 'DECLINED':
          await finish(session); // paying again needs a new payment from your backend
          return 'Payment declined';
        case 'UNDECIDED':
          return 'The payment is being processed'; // the charge exists: Check again
        case 'NOT_CHARGED':
          if (payment.state === 'CANCELED' || payment.state === 'TIMEOUTED') {
            await finish(session); // the payment is over
            return 'The payment has ended';
          }
          return 'The payment did not go through, try again'; // no charge exists
      }
    } catch (error) {
      console.warn('GoPay outcome not read', codeOf(error));
      setUndecided(true); // a charge may exist
      return 'The payment result is not known yet'; // see "After a network error"
    }
  }

  async function finish(session: PaymentSession) {
    setSession(null);
    await session.close();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="height" enabled={Platform.OS === 'android'}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16 }}>
        <PaymentCardForm formId={FORM_ID} validation="live" onValidityChange={setCardValid} />
        <Button
          title="Pay"
          onPress={() => run(charge)}
          disabled={!session || !cardValid || busy || undecided}
        />
        {undecided && <Button title="Check again" onPress={() => run(checkAgain)} disabled={busy} />}
        <Text>{status}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function closeQuietly(session: PaymentSession) {
  session.close().catch((error) => console.warn('Closing the payment session failed', error));
}

/** The code of a GopayError, for your log. Show the customer your own text. */
function codeOf(error: unknown): string {
  return error instanceof GopayError ? error.code : String(error);
}
```

### 3. What the screen does

- **`initialize`** runs once, outside any component. Calling it again, as a reload does, is safe: with the same
  connection the open sessions stay.
- **The session** starts in an effect when the checkout opens, and the effect's cleanup closes its handle. In React
  Strict Mode, which runs effects twice in development, the first run's handle closes and the second one keeps the
  session (see [Closing handles](#closing-handles) and
  [Starting the same payment twice](#starting-the-same-payment-twice)).
- **The card form** collects the card natively; `onValidityChange` enables the pay button. The keyboard setup around
  it is the one [Keyboard, focus and accessibility](#keyboard-focus-and-accessibility) recommends.
- **Pay** encrypts the card into a JWE with `submitCardForm`, charges it with `chargeWithEncryptedCard` and waits
  with `awaitChargeState`, which runs the 3-D Secure challenge itself ([Paying by card](#paying-by-card),
  [3DS](#3ds)).
- **The result** comes from `getPaymentOutcome`, also after a charge that threw: a declined charge, one still
  undecided, a closed 3-D Secure screen and a lost answer all end there, and nothing offers a second charge before
  the outcome is known ([After a network error](#after-a-network-error)). After `PAID` or `DECLINED`, and after
  `NOT_CHARGED` on a payment that is `'CANCELED'` or `'TIMEOUTED'`, the session closes; paying again then needs a new
  payment from your backend. `NOT_CHARGED` on a payment that is still open means no charge exists, and Pay is offered
  again.
- **Check again** replaces Pay while the outcome is `UNDECIDED` or could not be read: the charge exists, after a
  3-D Secure screen the customer closed (`PAYMENT_011`) or a charge not decided within 30 seconds (`PAYMENT_007`),
  and a second charge would only end with `PAYMENT_013`. It reads the charge with `getChargeState()`, opens the
  3-D Secure step again with `handle3dsVerification` while the charge is `'ACTION_REQUIRED'`, waits for the decision
  with `awaitChargeState` in `'manual'` mode, which opens no challenge itself, and reads the outcome again.
- **Leaving the screen** during a payment runs the effect's cleanup, which closes the session: a wait that runs ends
  with `AUTH_013`, while a 3-D Secure screen that is open stays. To show the result later, start the session again
  with the same `paymentId` and `paymentSecret` and read `getPaymentOutcome()`, or ask your backend.

A wallet button ([Paying with a wallet](#paying-with-a-wallet)) and a saved card
([Charging a saved card token](#charging-a-saved-card-token)) charge the same session in place of the card form, and
everything after the charge stays as above.

### 4. Paying on the sandbox

Build the app (`npx expo run:ios` or `npx expo run:android`; the package does not run in Expo Go), open the checkout
with a payment of 1 CZK from your backend and pay with the card `4444 4444 4444 4448`, expiry `12/28`, CVV `123`.
The screen shows `Paid`, and `GET /payments/{id}` on your server answers `PAID`. More cards are in
[Testing on the sandbox](#testing-on-the-sandbox).

## API overview

The API follows the native SDKs: the same names and shapes, with milliseconds for times and a `Promise` for
everything asynchronous. Every type and call is in the [API reference](#api-reference).

- **`GopaySDK`**: `version`, `chargeReturnUrl`, `initialize(config)`,
  `startPaymentSession({ paymentId, paymentSecret, scope? })`, `getPaymentSession(paymentId)` (a handle or
  `null`), `closeAllPaymentSessions()` and `isWalletAvailable()`.
- **`GopayConfig`**: `environment` (`'production'`, `'sandbox'` or `{ development: baseUrl }`), `clientId`,
  `shareableKey`, `debugLoggingEnabled`, `locale`, `customLocales` (the card form's own translations, see
  [Card form props](#card-form-props)), `requestTimeoutMs`, which is 30000 by default on both platforms, and
  `errorCallback` (see [Error callback](#error-callback)).
- **`PaymentSession`**: `paymentId`, `getStatus()`, `getPaymentOutcome()`, `chargeWithEncryptedCard(jwe, options?)`,
  `chargeWithCardToken(cardToken, options?)`, `chargeWithWallet(options?)`, `getChargeState()`,
  `awaitChargeState(options?)`, `handle3dsVerification({ redirectUrl, returnUrl? })`, `getQrPaymentInfo(format?)`
  and `close()`. In JS a session is a handle on the native session of its `paymentId`, and several handles may share
  one session (see below). A call on a closed handle, or on a session the native SDK no longer has, fails with
  `AUTH_013`.
- **`PaymentCardForm`**: `formId`, `style`, `theme`, `locale`, `localeStrings`, `validation`, `allowsAutofill`,
  `onValidityChange`, `submitAttempted` and `onSubmitAttemptedChange` ([Card form](#card-form),
  [Card form props](#card-form-props)); the form is submitted with `GopaySDK.submitCardForm(formId)` or
  `submitCardFormWithMetadata(formId)` and emptied with `clearCardFormData(formId)`.
- **Models** (`PaymentDetails`, `PaymentOutcome`, `ChargePaymentResponse`, `QrPaymentDetails`, …) have the
  property names of the native types. Enums are string literals with the gateway's values, `'UNKNOWN'` included
  where the native SDKs map a value they do not know to it. `PaymentDetails` has no `paymentSecret`: no secret
  comes back to JS.

### Starting the same payment twice

Unlike the native SDKs, `startPaymentSession` for a payment that has a session already resolves with a handle on
that session instead of failing with `AUTH_012`. A reload or React Strict Mode, which runs effects twice in
development, then needs no special care. JS asks the native SDK first, so a start after the session exists sends
nothing and its `paymentSecret` goes nowhere: the session keeps the credentials it started with. The secret reaches
the gateway a second time in two cases only. When two starts of the same payment run at the same time, as the two
effect runs of Strict Mode do (the second starts before the first has an answer), the second one sends its secret
before the native SDK answers `AUTH_012`; it then resolves with a handle too, unless the gateway refuses that
secret. And when `closeAllPaymentSessions` overlaps a start, it may have closed the session the start opened,
so the start asks again and starts natively once more with its secret. Every other error of the start is thrown as
it is.

### Closing handles

Every handle from `startPaymentSession` or `getPaymentSession` is closed on its own: `close()` closes that handle
for good, and the native session closes with the last open handle on it. An effect's cleanup may therefore always
call `close()`, as the effect in the [Quick start](#2-the-checkout-screen) does: it keeps the handle the start
resolved with, closes it in the cleanup, and closes it at once when the start resolves after the cleanup ran.

In Strict Mode the first run's handle closes, and the second run's handle keeps the session. A closed handle
answers `AUTH_013`, also after a new session of the same payment starts, and closing it again does nothing.
`closeAllPaymentSessions()` closes every handle. After a reload JS no longer knows the handles it gave out; the
native session stays, and the next start or `getPaymentSession` finds it.

---

## Card form

`PaymentCardForm` shows the card form of the native SDK, `PaymentCardForm` of the iOS SDK (SwiftUI) and of the
Android SDK (Compose), as it is: its fields, validation and look are the native ones. The card the user types stays
in the native SDK; JS submits the form by its `formId` and receives only the JWE, which the app charges on the
payment's session or sends to the merchant's backend to save the card as a card token.

```tsx
import { GopaySDK, PaymentCardForm } from '@gopaycz/gopay-react-native-sdk';

<PaymentCardForm formId="checkout" style={{ marginHorizontal: 16 }} />;

const jwe = await GopaySDK.submitCardForm('checkout');
```

- **`PaymentCardForm`** takes `formId`, `style` and the props in [Card form props](#card-form-props). `formId`
  is required here and in the three calls, unlike in the native SDKs, where a missing id means the form that was
  active last: a deliberate narrowing. Keep one form on screen per `formId`: a second form under the same id takes
  it over, and what the user types into the first one goes nowhere until the second one leaves; then the first one
  is read again, with what it shows. `clearCardFormData` empties both. Changing `formId` on a mounted form moves the
  form and the card the user has typed to the new id.
- **`GopaySDK.submitCardForm(formId)`** resolves with the JWE. Charge it, or send it to your backend to save the
  card, promptly: the gateway accepts each JWE once and within 10 minutes of its creation. Do not log it. On
  success the SDK drops the card and empties the form; a failure leaves the card as the user typed it. One submit
  runs per form: a second call while it runs encrypts nothing again and gets the same JWE or the same error, and the
  fields take no edit meanwhile.
- **`GopaySDK.submitCardFormWithMetadata(formId)`** resolves with the JWE and what the gateway knows about the card,
  see [Card metadata](#card-metadata).
- **`GopaySDK.clearCardFormData(formId)`** drops the card and empties the form, for when the user abandons the
  checkout while the form stays on screen. It never throws.
- **Errors:** `VALIDATION_008` when no form is on screen under `formId` or its fields are empty, `VALIDATION_007`
  when the card is invalid, `CONFIG_001` before `initialize`.

Call `initialize` before you show the form. The form shows before it too, and `clearCardFormData` empties it, but a
submit fails with `CONFIG_001` until then.

**Width and height.** The parent must give the form its width: the form has no width of its own. In a column with
the default `alignItems: 'stretch'` it gets the column's width; under `alignItems: 'center'` or in a row, give it
one, or it stays invisible (in development the component warns once):

```tsx
<View style={{ alignItems: 'center' }}>
  <PaymentCardForm formId="checkout" style={{ alignSelf: 'stretch' }} />
</View>
<View style={{ flexDirection: 'row' }}>
  <PaymentCardForm formId="checkout" style={{ flex: 1 }} />
</View>
```

The form measures the height it needs at that width and takes it, also after a rotation or a change of the text
size. A `height` in `style`, also inside an array of styles, wins over the measured one, and then the layout is
yours: a form taller than that is cut off below.

**Unmounting** the component drops the card, natively. Navigating away, a reload of the JS bundle and a remount
after Fast Refresh leave an empty form; a Fast Refresh that keeps the component, and the app going to the
background and back, keep the card. A virtualized list (`FlatList`, `SectionList`) unmounts rows that scroll out
of view and so drops the card, and so does a scroll view with `removeClippedSubviews`, which detaches the views it
clips out of view: keep the form outside them.

**Screenshots on Android.** While the form is mounted, the Android SDK sets `FLAG_SECURE` on the window it is in,
which in React Native is the window of the whole app: no screenshots or screen recordings of any screen while the
form is mounted. The flag comes off when the form unmounts, unless the window had it before. In a debuggable build
the SDK does not set it, so screenshots keep working during development. On iOS the form covers itself in the app
switcher and while the screen is recorded.

### Keyboard, focus and accessibility

The fields are the native SDK's own text fields with a numeric keyboard. The focus moves on by itself from the card
number to the expiry and the CVV once a field is complete and valid; on Android the keyboard has Next, and Done on
the CVV. React Native does not know about these fields, though: `Keyboard.dismiss()` and a tap outside with
`keyboardShouldPersistTaps` reach only React Native's own `TextInput`, and so does, on Android, a `ScrollView` that
scrolls to a focused field. Put the form in a screen like this one:

```tsx
<KeyboardAvoidingView style={{ flex: 1 }} behavior="height" enabled={Platform.OS === 'android'}>
  <ScrollView
    automaticallyAdjustKeyboardInsets
    keyboardDismissMode="on-drag"
    keyboardShouldPersistTaps="handled">
    {/* the order, the address… */}
    <PaymentCardForm formId="checkout" />
    <Button title="Pay" onPress={pay} />
  </ScrollView>
</KeyboardAvoidingView>
```

- **Fields above the keyboard.** On iOS, `automaticallyAdjustKeyboardInsets` on the `ScrollView` is enough: the form
  tells the scroll view where its focused field is, and the scroll view keeps that field above the keyboard as it
  does for a `TextInput`. In our checks (iOS 26.4) that held also when the focus moved on to the expiry and the CVV
  and after a rotation, and a `KeyboardAvoidingView` on iOS brought the field only partly into view; leave it off
  there. On Android the window of an Expo app (edge to edge) does not shrink for the keyboard, so the `ScrollView`
  needs a `KeyboardAvoidingView` with `behavior="height"`; with it the form scrolled above the keyboard in our checks
  (Android 16). Either way the pay button under the form can be scrolled to while the keyboard is up.
- **Closing the keyboard.** `Keyboard.dismiss()` does nothing to the form on either platform. On iOS the numeric
  keyboard has no return key: use `keyboardDismissMode="on-drag"` (or `"interactive"`) on the `ScrollView`, so that
  dragging the screen closes it. On Android the user closes it with Done on the CVV or with Back; `on-drag` does not
  reach the form there. On iOS `clearCardFormData` and a successful submit, which empties the form, close the keyboard
  too; on Android the focus and the keyboard stay after both.
- **Focus when the form goes.** When the form leaves the screen with the focus in it (unmounted, or the screen
  left), the keyboard closes and no other field takes the focus, on both platforms. A change of a prop such as
  `theme` keeps the focus and the keyboard. Back from the background, the focused field of the form has the focus
  again. A known limitation on Android, from Compose: its keyboard opens again too, also when the user had closed it
  before.
- **Safe area.** Like a `TextInput`, the form has no safe area of its own: on iOS in landscape the camera housing
  covers its edge unless the screen keeps its content in the safe area (for example with `SafeAreaView` or
  `useSafeAreaInsets` of `react-native-safe-area-context`).
- **Screen readers.** VoiceOver and TalkBack reach the fields where the form is, in the reading order of the screen
  around it. A field is read with its placeholder or value; the visible label is a text of its own just before the
  field, and a validation error a text just after it, read in that order but not announced when they appear. With
  `labelHidden: true` in `theme` the label becomes the field's own label. Do not set `accessible` on a view around
  the form: on iOS it groups everything in it into one element, and the fields can no longer be reached.
- **Right to left.** The form follows React Native's layout direction, from `I18nManager` or a `direction` style on
  a view around it, and mirrors with the screen: labels and the expiry on the right, the CVV on the left. On Android
  the SDK keeps the digits of the card number left to right; on iOS they stayed left to right in our checks (iOS
  26.4), typed, as the placeholder and pasted.
- **Text size.** The form follows the system text size (Dynamic Type, font scale) and measures its height again
  when it changes; in our checks (iOS 26.4, Android 16) nothing overlapped at the largest size.

### Card form props

```tsx
<PaymentCardForm
  formId="checkout"
  theme={{ labelColor: '#6A1B9A', inputBorderRadius: 12 }}
  locale="en"
  validation="onSubmit"
  allowsAutofill
  onValidityChange={setPayEnabled}
/>
```

| Prop | Type | Left out |
|---|---|---|
| `theme` | `PaymentCardFormTheme` | the native look |
| `locale` | `string` | `GopayConfig.locale`, then the device language, then Czech |
| `localeStrings` | `GopayLocaleStrings` | the strings of `locale` |
| `validation` | `'hidden' \| 'live' \| 'onSubmit'` | `'hidden'` |
| `allowsAutofill` | `boolean` | `false` |
| `onValidityChange` | `(isValid: boolean) => void` | |
| `submitAttempted` | `boolean` | the form keeps the flag itself |
| `onSubmitAttemptedChange` | `(attempted: boolean) => void` | |

The names, values and defaults are those of the native `PaymentCardForm`. A prop left out is not passed, so the
native default applies: the SDK's default theme, and for `validation` and `allowsAutofill` the bridge's copy of the
SDK's defaults (`'hidden'`, `false`), which the native SDKs give no way to read. A new value of any prop applies to
the form on screen: the card typed into it stays, and the form measures its height again. Out of the form come only
its height, its overall validity and the submit flag, never anything about the card.

**Theme.** `PaymentCardFormTheme` has the 28 keys the iOS and Android themes share, named as there (and after the
GoPay web card form), all optional:

- colors as hex strings, `#RRGGBB` or `#RRGGBBAA` (alpha last): `labelColor`, `inputTextColor`, `placeholderColor`,
  `inputBorderColor`, `inputBackgroundColor`, `inputErrorBorderColor`, `errorTextColor`, `formBackgroundColor`;
- lengths as numbers from 0 to 1000, points on iOS and dp on Android: `inputHeight`, `inputBorderWidth`,
  `inputPaddingVertical`, `inputPaddingHorizontal`, `inputBorderRadius`, `errorMinHeight`, `errorSpacing`,
  `groupSpacing`, `fieldSpacing`, `formPadding`;
- type as numbers, points on iOS and sp on Android: `labelFontSize`, `inputFontSize`, `errorFontSize` above 0 up to
  200, `labelLineHeight` above 0 up to 400, `labelLetterSpacing` from -100 to 100; weights as CSS numbers from 100
  to 900: `labelFontWeight`, `inputFontWeight`;
- `labelUppercase`, `labelHidden` as booleans and `fontFamily` as a font name.

A key left out keeps the native default, including the colors that follow light and dark mode (the system colors
on iOS, the app theme's colors on Android); the bridge fills in nothing. A key with a value the form cannot use (a
color that is not hex, a number outside the ranges above, a key the iOS and Android themes do not share, such as
Android's `helperTextColor`) is ignored, with a warning in development, and the form keeps its default there; the
native views skip such a value too, so the form never fails on a theme. The limits are far above any real form;
they keep a typo from reaching a layout that cannot hold it (Android measures in 32-bit floats). The package exports
them, read-only, as `PAYMENT_CARD_FORM_THEME_LIMITS` (`length`, `fontSize`, `lineHeight`, `letterSpacing`).

The default colors change with the system's light or dark mode while the form is on screen, and the card stays.
On Android they are the app theme's, so they turn dark only where the app's theme has a dark variant. State the
colors in `theme` where that matters.

This is a trap on both platforms for a screen the app paints itself. The colors `theme` leaves out follow the
system's dark mode: on iOS they are system colors, on Android the app theme's, and the theme of a new Expo app is
`Theme.AppCompat.DayNight`. The form's background is transparent. So in dark mode a screen with a fixed light
background gets light text, light placeholders and light borders on light: the form looks empty. On iOS
`"userInterfaceStyle": "light"` in `app.json` locks the app to light; on Android, according to `npx expo prebuild`,
Expo applies it only with `expo-system-ui` installed. Either paint the screens from `useColorScheme()`, as the
example app does, lock the app to light, or state the colors in `theme`.

`fontFamily` names a font the app has. iOS takes the name of a font family (`Inter`, in any letter case) or the
PostScript or full name of one of its faces (`Inter-Regular`); a face name picks only its family, and the weights
below pick the face (`Inter-Bold` with the default weights gives the regular face). Android takes the name React
Native knows for `fontFamily` in a style: the name a font was loaded under with `expo-font`, or the name of a file
in `assets/fonts`, and a system family (`monospace`, `serif`). On iOS the name a font was loaded under with
`expo-font` (the key in `useFonts`) is found only when it is one of those names of the font. A name a platform does
not find leaves the system font, with the weights. A name that works on both: load the font with `expo-font` under
its family name (`useFonts({ Inter: require('./Inter-Regular.ttf') })`) and pass that name. `labelFontWeight` and
`inputFontWeight` apply to the font on both: iOS takes the bold face of the family from 600, Android the face of
that weight where the font has one (a family registered with `expo-font`, `<name>_bold` in `assets/fonts` from 600)
and otherwise draws the regular face heavier. Android looks the font up when the theme arrives, so render the form
once the fonts are loaded (`useFonts` returns `true`); a font loaded later applies only with the next theme.

**Language.** `locale` picks one of the SDK's languages by code (`'cs'`, `'en'`, `'de'`, …). `localeStrings` sets
the strings directly and takes precedence over `locale`. It needs all 12 keys of `GopayLocaleStrings` (`panLabel`,
`panPlaceholder`, `expLabel`, `expPlaceholder`, `cvvLabel`, `cvvPlaceholder`, `pay`, `panErrorPattern`,
`expErrorPattern`, `cvvErrorPattern`, `patternErrorMessage`, `requiredErrorMessage`): a set with a key missing is
ignored, with a warning in development, and the form follows `locale`. `pay` is for the app's own button; the form
has none. The optional `screenCaptureNotice` is iOS only: the text the iOS form shows over itself while the screen
is recorded or mirrored. Left out, that cover shows no text, as in the iOS SDK. Android has no such cover, it keeps
the window out of captures (`FLAG_SECURE`), and ignores the key.

**Custom locales.** `GopayConfig.customLocales` registers your own translations with `initialize`, by locale code,
each a complete `GopayLocaleStrings`. They take precedence over the SDK's language of the same code, and `locale`
on the form (or in the config) selects them:

```tsx
GopaySDK.initialize({ environment: 'sandbox', clientId, shareableKey, customLocales: { sk: slovakStrings } });

<PaymentCardForm formId="checkout" locale="sk" />;
```

The native SDKs keep only the language part of a code (`'sk-SK'` is `'sk'`), so keep one code per language: two
that reduce to one (`'cs'` and `'cs-CZ'`) both go to the native SDKs, with a warning in development, and which of
them the form uses is not defined. An entry with a key missing is left out, with a warning in development, and
`initialize` registers the others. A later `initialize` replaces them: an entry its config leaves out is removed,
and one without `customLocales` removes them all. A form on screen may show the old strings until it renders
again (a prop changes); mounting it again makes sure.

**Validation.** `validation` decides when the form shows its own errors under the fields, in the language of the
form: `'hidden'` never (the app shows its own); `'live'` for a field once the user is done with it, and after a
submit for every field typed into, while an empty field is never marked in this mode; `'onSubmit'` for every
invalid field, empty ones included, once a submit was attempted.

A mode changed on the form on screen applies at once, to the fields and to what the next submit and clear do.

**`onValidityChange`** is told whether the card in the form passes its validation: when the form appears, whenever
that flips, and `false` when the form leaves. Use it to enable the pay button. On Android a configuration change
that recreates the Activity (a change of the font size or the language; a rotation does not recreate it in a
default Expo app) is the native form's own case: the form that leaves reports nothing, and the form that comes back
reports the card it took over. iOS has no such case.

**`submitAttempted`** is the flag by which `'onSubmit'` shows the errors of every invalid field and `'live'` those
of every field typed into: whether a submit was attempted since the fields were last emptied. Left out, the form
keeps it: `submitCardForm` raises it, emptying the form (a successful submit, `clearCardFormData`) lowers it. Set it
to raise the errors yourself, for example when your pay button is tapped before you call the SDK. Then the value you
pass is the flag, as in the native SDKs: `onSubmitAttemptedChange` tells you when the SDK changes it (`false` also
when the form registered under `formId` leaves the window, a screen a navigator detaches or a scroll view with
`removeClippedSubviews` clips, on both platforms; a form that another one under the same `formId` replaced reports
nothing as it leaves; when you unmount the component, no event reaches it, so lower your flag yourself there), and
you store the value and pass it back, or the flag stays as you set it. Store it in the handler itself,
synchronously, as `setAttempted` below does. Passing it back raises no new event. Until the component renders after
the event, the render your stored value arrives with, the form keeps the value it reported, so that a second change
right after it, a failed `submitCardForm` and `clearCardFormData` in its `catch`, is not lost.
`onSubmitAttemptedChange` is told nothing while `submitAttempted` is left out.

`submitCardForm` raises the flag in every `validation` mode, `'hidden'` included, where the form shows no errors but
your handler hears `true`. You may start or stop driving the flag on the form on screen; when you stop (pass
`undefined` after a value), the form carries on from the last value it showed.

```tsx
const [attempted, setAttempted] = useState(false);

<PaymentCardForm
  formId="checkout"
  validation="onSubmit"
  submitAttempted={attempted}
  onSubmitAttemptedChange={setAttempted}
/>;
```

**`allowsAutofill`** lets the system offer a saved card for the card number and the expiry: iOS autofill (the
expiry from iOS 17), Android autofill services. Never the CVV.

### Card metadata

`GopaySDK.submitCardFormWithMetadata(formId)` is `submitCardForm` that also tells you what the gateway knows about
the card. It resolves with `{ encryptedPayload, cardMetadata? }`: the JWE and a `CardMetadata`.

```ts
const { encryptedPayload, cardMetadata } = await GopaySDK.submitCardFormWithMetadata('checkout');
await session.chargeWithEncryptedCard(encryptedPayload); // or send it to your backend to save the card
if (cardMetadata) {
  setCardLabel(`${cardMetadata.scheme} ${cardMetadata.serviceType ?? ''}`); // 'VISA DEBIT'
}
```

| Field | Type | What it is |
| --- | --- | --- |
| `scheme` | `CardScheme` | `'VISA'` or `'MASTERCARD'`. Always there. |
| `corporate` | `boolean` | Whether the card is a corporate card. Always there. |
| `brand` | `string`, optional | The product level of the card, such as `GOLD`. |
| `serviceType` | `'DEBIT'` or `'CREDIT'`, optional | Whether it is a debit or a credit card. |
| `issuer` | `string`, optional | The name of the bank that issued the card. |
| `issuerCountry` | `string`, optional | The issuer's country, ISO 3166-1 alpha-3, such as `CZE`. |

The native SDK sends the first eight digits of the card number to `POST /cards/bin-lookup`, with the shareable key,
while it encrypts the card; the digits never reach JS. The lookup never fails the submit: `cardMetadata` is missing
when the gateway knows nothing about the card, when the lookup fails and when it takes longer than 3 seconds, and the
JWE comes all the same. An optional field is missing when the gateway does not send it.

Everything else is `submitCardForm`: the same validation, the same errors, the same emptied form. Use the metadata
to show the card or to pick a flow; do not let a payment depend on it. The call can take up to 3 seconds longer than
`submitCardForm`, so keep the pay button disabled until it returns.

## Paying by card

The card is charged on the payment's session; the charge goes through the native SDK, which adds the device's
browser data for 3DS. The [Quick start](#2-the-checkout-screen) shows the whole of a card payment: `submitCardForm`,
`chargeWithEncryptedCard` (or `chargeWithCardToken`), `awaitChargeState`, which runs the 3DS challenge itself, then
`getPaymentOutcome` for the result and `close()`. The calls in detail:

- **`chargeWithEncryptedCard(jwe, options?)`** charges with the JWE from `submitCardForm`; the gateway takes each
  JWE once. **`chargeWithCardToken(cardToken, options?)`** charges with a permanent card token your backend got
  from the gateway. Both resolve with the charge as the gateway answered (often `'REQUESTED'` or
  `'ACTION_REQUIRED'`); a refused charge throws, with the charge as `chargeState` when the native error has it.
  Do not log the JWE or the token.
- **`options.challengePreference`**: `'AUTO'`, `'CHALLENGE_PREFERRED'` or `'NO_CHALLENGE_PREFERRED'`, forwarded to
  the gateway; without it the charge sends none.
- **`awaitChargeState(options?)`** polls the charge until it is decided and resolves with it once it is
  `'SUCCEEDED'`. A `'FAILED'` charge throws `PAYMENT_006`, a charge still undecided after `initialTimeoutMs`
  throws `PAYMENT_007` (the charge is not over then: read `getChargeState()` or wait for your backend's
  notification), both with the charge as `chargeState`. On a payment that has no charge yet the wait ends at
  once with `PAYMENT_012`, as in the native SDKs, not with a timeout. Options, each with the native default when
  left out:
  - `intervalMs`: the pause between two reads, default `1000`.
  - `initialTimeoutMs`: how long the charge may stay undecided, default `30000`, counted from the call. A 3DS
    challenge lifts it; after an automatic challenge it starts again.
  - `threeDSMode`: `'automatic'` (default) opens the 3DS challenge in the native SDK and polls on once it closes.
    `'manual'` only reports the address through `onActionRequired` and polls on without a timeout; the challenge
    is then yours to run, with `handle3dsVerification` (see [3DS](#3ds)), and nothing opens by itself. Any other
    value throws `VALIDATION_007`, so that a misspelt `'manual'` never opens a challenge the app meant to run.
  - `returnUrl`: the `callback.return_url` the payment was created with, where the automatic challenge ends.
    Without a usable one (missing, not `http(s)` or without a host), the SDK waits for `GopaySDK.chargeReturnUrl`
    instead, and then the payment has to be created with that address, on both platforms.
  - `onStateChange(charge)`: every charge state the call reads, the last one included.
  - `onActionRequired(redirectUrl)`: once for each new 3DS address, before the call settles (see below).

  Zero, a negative time or `NaN` throws `VALIDATION_007` on both platforms before anything is read. The
  SDK finds the screen for the challenge itself.

### Charging a saved card token

When your backend has saved the card as a token (`POST /cards/tokens`, step 6 of [Your backend](#your-backend)) and
hands it to the app, the same session charges the token in place of the JWE, without the card form, and everything
after the charge stays as above:

```ts
await session.chargeWithCardToken(cardToken);
await session.awaitChargeState({ returnUrl });
```

Card tokenization is off until GoPay enables it for you through `integration@gopay.com`. The card form needs no such
step.

### Callbacks and reloads

**Callbacks.** `onStateChange` and `onActionRequired` run in the order the native SDK calls them, and all of them
have run before the `Promise` of `awaitChargeState` resolves or rejects. They come from native as events, so they
run a moment after the native SDK reads the state, never during the read. The callbacks are dropped when the call
ends; two waits on the same payment each get only their own states. Two differences from the native SDKs follow:

- `onActionRequired` runs before the `Promise` settles, but not before the challenge opens: in `'automatic'` mode
  the native SDK opens it without waiting for JS, so the challenge may be on screen already when the callback
  runs. (Natively the callback runs before the challenge opens.)
- An exception thrown by a callback does not end the wait: the bridge logs it with `console.error` and the call
  ends as the native SDK ends it. On Android, by contrast, a native `onStateChange` or `onActionRequired` that
  throws ends the call with that exception; on iOS the callbacks cannot throw.

A closed handle answers `AUTH_013` at once. Closing the session while a wait runs, by its last handle or by
`closeAllPaymentSessions()`, ends the wait with `AUTH_013` at its next read.

**After a reload** JS no longer hears a wait or a `handle3dsVerification` that was running. On Android the bridge's
native calls are cancelled with the old JS context, so the wait stops and a 3DS challenge that is open closes; on
iOS the wait runs on to its end and its states go nowhere, and an open challenge stays until the user answers or
closes it. (In `'manual'` mode a wait that has reported an address has no end of its own: it runs until the gateway
decides the charge or the session closes, so to stop it after a reload, get the session with `getPaymentSession`
and `close()` it.) Nothing is charged twice either way: after the reload, read `getChargeState()` or
`getPaymentOutcome()` on the session, which stays, before you offer to pay again.

## 3DS

The gateway decides whether a charge needs a 3DS challenge: the charge then reports `'ACTION_REQUIRED'` with an
address (`action.redirectUrl`), and the challenge runs in a screen of the native SDK, a web view over the app.

**`'automatic'` is enough for most apps.** `awaitChargeState()` opens the challenge itself as soon as the gateway
asks for it and polls on once it is over, as in the steps above; the app only passes `returnUrl`.

**`'manual'` with `handle3dsVerification`** is for an app that decides itself when the challenge opens: after a
screen of its own that tells the user what comes, once its own sheet or animation is gone, or again after the user
closed the challenge by mistake (the automatic mode opens each address once). The wait reports each address once,
and the app keeps it and opens it:

```ts
const openChallenge = (redirectUrl: string) =>
  session.handle3dsVerification({ redirectUrl, returnUrl }).catch((error) => {
    // PAYMENT_011: the user closed the challenge, PAYMENT_010: it never reached the user
    if (error instanceof GopayError) setChallengeError(error.code);
  });

const charge = await session.awaitChargeState({
  threeDSMode: 'manual',
  onActionRequired: (redirectUrl) => {
    setChallengeUrl(redirectUrl); // reported once: keep it, to open the challenge again
    openChallenge(redirectUrl);
  },
});
```

- **`handle3dsVerification({ redirectUrl, returnUrl? })`** opens the challenge at `redirectUrl` and resolves once
  it is answered. That says only that the challenge came back, not that the payment went through: the wait that
  runs, or `getChargeState()`, tells. The native SDK finds the screen to open it from, over a React Native `Modal`
  too.
- **`redirectUrl`** is the `action.redirectUrl` of the charge, as `onActionRequired` reports it. One that does not
  start with `http://` or `https://` throws `PAYMENT_010` before anything opens, on both platforms.
- **`returnUrl`** is the `callback.return_url` the payment was created with, where the challenge ends, as for
  `awaitChargeState`. Without a usable one (missing, not `http(s)` or without a host) the SDK waits for
  `GopaySDK.chargeReturnUrl` instead, and then the payment has to be created with that address, or the screen never
  closes by itself and the user can only close it.
- **Errors:** `PAYMENT_011` when the user closes the challenge (the charge may still be through: read
  `getChargeState()` before you offer to pay again), `PAYMENT_010` when the challenge never reached the user (a
  page that did not load, an address that is not `http(s)`), `PAYMENT_008` while another challenge is open, one
  that `awaitChargeState` opened in `'automatic'` mode too, and on Android also while another call still waits for a
  screen to open its challenge from: one challenge runs at a time in the app. On iOS a call that finds no view
  controller to present from fails with `INTERNAL_001`.
- **The wait goes on.** In `'manual'` mode `awaitChargeState` has no timeout once it reported an address, and what
  `handle3dsVerification` ends with does not end it: after `PAYMENT_011` or `PAYMENT_010` it polls on until the
  gateway decides the charge. Open the challenge again with the same address, which `onActionRequired` reported
  only once, so keep it; or end the wait by closing the session (`AUTH_013` at its next read).
- **A closed handle** answers `AUTH_013`, and so does a session the native SDK no longer has. (The native
  `handle3dsVerification` runs on a closed session too; the bridge finds the session by its `paymentId`, so here
  it does not.) A challenge that is open stays when the session closes.
- **On Android** the call waits, without a limit, for a screen of the app to be in front before it opens the
  challenge, so one started while the app is in the background opens when the app comes back; closing the session
  ends that wait with `AUTH_013`. The challenge is an Activity of its own on top of the app's. A user who leaves
  during a challenge and comes back through the recent apps finds it as it was; coming back in a way that starts
  the app's main Activity again closes it, because React Native's Activity is `singleTask` and Android then closes
  what is above it. That ends the challenge with `PAYMENT_011`. In `'automatic'` mode the same error ends
  `awaitChargeState` too, so nothing waits any more; in `'manual'` mode the wait goes on. Either way the user may
  have answered the challenge before leaving: read `getChargeState()`, and while it is `'ACTION_REQUIRED'`, open
  the challenge again with `handle3dsVerification` and its `action.redirectUrl`.

## Paying with a wallet

Apple Pay on iOS and Google Pay on Android go through the same two calls. The native SDK fetches the wallet's
configuration for the payment from the gateway, shows the sheet and charges the token it returns; the token never
reaches JS.

```ts
import { GopayError, GopaySDK } from '@gopaycz/gopay-react-native-sdk';

// When the checkout opens: the device decides whether to show the Apple Pay or Google Pay button.
const showWallet = await GopaySDK.isWalletAvailable();

// When the user taps it:
try {
  await session.chargeWithWallet(); // shows the sheet and charges
  await session.awaitChargeState({ returnUrl }); // as after a card charge, 3DS included
} catch (error) {
  if (error instanceof GopayError && error.code === 'PAYMENT_011') {
    // The sheet was closed without paying: nothing was charged, the payment and its session stay.
  }
}
```

- **`GopaySDK.isWalletAvailable()`** checks the device only and never rejects with a `GopayError`: where the device
  cannot tell, the answer is `false`. Whether the user has a card in the wallet is not checked (the sheet lets them
  add one), and neither are the card networks of a particular payment. On iOS it needs no `initialize`. On Android
  it passes on what Google Play services answer in the environment the config implies (`TEST` unless the
  environment is `'production'`), and answers `false` before `initialize` and where Play services cannot be asked.
- **`session.chargeWithWallet(options?)`** takes the same `challengePreference` as the card charges and resolves
  with the charge as the gateway answered; read the result with `awaitChargeState`. Show the button by
  `isWalletAvailable` alone and leave the wallet's configuration to this call: a payment the wallet cannot pay then
  fails here, before a charge exists. The browser data for 3DS comes from the device. The native SDKs' `getWalletInfo`
  and the `browserData` parameter are not in the package.
- **One sheet at a time** in the app; a second call while one is open rejects with `PAYMENT_009`.
- **On Android** the sheet opens from the screen of the app that is in front. With none in front, the app in the
  background say, the call fails at once with `PAYMENT_003` and nothing is charged. (The 3DS challenge waits for the
  app to come back; Google Pay does not.)

| Code | Apple Pay (iOS) | Google Pay (Android) |
| --- | --- | --- |
| `PAYMENT_011` | The sheet was closed without paying | The same |
| `PAYMENT_004` | Apple Pay cannot be used: the device cannot pay with it, the payment allows no card network Apple Pay supports, or the sheet could not be shown, also when the Merchant ID the gateway sends is not in the app's entitlement | Google Pay cannot show its sheet on this device |
| `PAYMENT_003` | The sheet gave no usable token; the iOS Simulator always gives an empty one | Any other failure of the sheet or its token, a call with no screen of the app in front, or a sheet that did not appear within 30 seconds |
| `PAYMENT_009` | Another wallet sheet is open | The same |

Before the sheet, fetching the wallet's configuration fails as a request does (`NETWORK_*`, with `httpStatus` and
`gatewayError`), for example when the wallet is not enabled for the merchant at GoPay. After the sheet, a charge
that fails keeps its own code. While the payment has no charge yet, after `PAYMENT_011` say, `getChargeState()`
rejects with `PAYMENT_012`. The native SDKs do not report `PAYMENT_011` to `errorCallback`.

### Setting up Apple Pay

The sheet works only once the app and GoPay are set up for it. The steps are in the GoPay guide,
[Setting up Apple Pay, In the merchant's application](https://api-docs.gopay.com/en/docs/06-apple-pay-setup.md); in
short, you create two Apple Merchant IDs, one for the sandbox and one for production, send them to GoPay through
`integration@gopay.com`, turn the certificate signing request GoPay sends for each into a Payment Processing
Certificate and send it back, and turn on Apple Pay for the app's App ID with both Merchant IDs. How the app pays is
in GoPay's [Paying with Apple Pay](https://api-docs.gopay.com/en/docs/06-apple-pay.md).

The Merchant ID, the card networks and the amounts on the sheet come from the gateway for each payment; the
package has no Apple Pay settings of its own. The Merchant ID the gateway sends has to be in the app's entitlement
`com.apple.developer.in-app-payments`, otherwise the call rejects with `PAYMENT_004`. In an Expo app the package's
config plugin writes it at prebuild:

```json
{
  "expo": {
    "plugins": [
      [
        "@gopaycz/gopay-react-native-sdk",
        { "merchantIdentifier": ["merchant.com.example.shop.sandbox", "merchant.com.example.shop"] }
      ]
    ]
  }
}
```

`npx expo install @gopaycz/gopay-react-native-sdk` has already added the plugin to `plugins` in `app.json`, as a bare
entry without options: give that entry the options instead of adding the plugin a second time.
`merchantIdentifier` takes one Merchant ID or an array of them; list both, the sandbox one and the production one.
Merchant IDs the entitlement has already stay; without `merchantIdentifier` the plugin changes nothing. The App ID
of the app needs Apple Pay with the same Merchant IDs in Apple's developer portal, so that the provisioning profile
allows the entitlement. In an app without prebuild, add the Apple Pay capability with the Merchant IDs in Xcode
instead.

In the iOS Simulator the sheet shows, but gives back an empty token, so the call ends with `PAYMENT_003`. Test the
payment on a device signed in with an Apple Pay sandbox tester account, see Apple's
[Apple Pay sandbox testing](https://developer.apple.com/apple-pay/sandbox-testing/).

### Setting up Google Pay

The plugin writes nothing for Android. The environment (`TEST` or `PRODUCTION`), the card networks, the amount and
the tokenization parameters come from the gateway for each payment. In the sandbox nothing has to be set up on
Google's side: the gateway answers with `TEST`, and Google Pay shows test cards under an unverified-merchant banner.
Production needs the app registered in the [Google Pay & Wallet Console](https://pay.google.com/business/console)
and approved, and your Google merchant identifier sent to GoPay; the steps are in the GoPay guide,
[Setting up Google Pay, In the merchant's application](https://api-docs.gopay.com/en/docs/07-google-pay-setup.md). How
the app pays is in GoPay's [Paying with Google Pay](https://api-docs.gopay.com/en/docs/07-google-pay.md).

On an Android emulator without a Google account we saw `isWalletAvailable()` answer `false`, and
`chargeWithWallet()` called there anyway showed Google Play services' message that Google Pay needs a Google
account; closing it rejected with `PAYMENT_011`. Test the payment on a device or an emulator with Google Play and a
Google account.

In a release build with minification (R8) that is also marked `debuggable true`, the Android SDK 3.2.0 answers
`isWalletAvailable()` with `false` and Google Pay does not show; the log has `Cannot serialize Kotlin type` for the
SDK's `GooglePayHelper$IsReadyToPayRequest`. A regular release build and a debug build without minification are not
affected.

## QR payment

`session.getQrPaymentInfo(format?)` reads the details for paying the payment by bank transfer, with QR codes for a
banking app (`GET /payments/{id}/qr-payment/info`). It charges nothing, and the customer may still pay the same
payment by card or wallet instead.

```tsx
const qr = await session.getQrPaymentInfo('png');
const image = qr.qrCode.spayd ?? qr.qrCode.paybysquare ?? qr.qrCode.sepa;

<View>
  {image && (
    <Image source={{ uri: `data:image/png;base64,${image}` }} style={{ width: 200, height: 200 }} />
  )}
  <Text>{qr.recipient.bankAccount?.international?.iban}</Text>
  <Text>{qr.recipient.bankAccount?.local?.variableSymbol}</Text>
</View>;
```

`QrPaymentDetails` has:

- `amount` in the currency's minor units and `currency`;
- `recipient`: `name`, `bankAccount` with `local` (`prefix`, `accountNumber`, `bankCode`, `variableSymbol`) and
  `international` (`bic`, `iban`, `reference`), and `address` (`street`, `city`, `zipCode`, `country`);
- `qrCode`: one image per regional format the gateway offers for the payment, each a base64 string: `spayd` (Czech
  Republic), `paybysquare` (Slovakia), `sepa` (EUR payments) and `mnbQr` (Hungary, which according to GoPay the API
  does not return yet). Show the one that fits the customer.

`format` is the encoding of the images, `'png'` or `'svg'`; left out, the gateway sends PNG. It does not choose
between the regional formats. React Native's `Image` draws the PNG as above; an SVG needs a library that draws SVG.

According to the GoPay guide ([QR Payment](https://api-docs.gopay.com/en/docs/08-qr-payment.md)), a QR is available
only for payments in CZK and EUR, the gateway refuses it for another currency with HTTP 409, and requesting it
extends the payment's timeout to four days without changing its state. Whichever way pays first wins: a transfer that
arrives after the payment was paid by card or wallet goes back to the payer. A transfer creates no charge the app
can wait for: GoPay charges the payment when the money arrives, your backend learns it from the `payments.paid`
webhook, and the app reads the state with `getStatus()`. `example/DemoCheckout.tsx` shows the transfer next to the
card form.

## Errors

Every failure of the SDK is thrown as a `GopayError` with the shared `code` of the native SDKs (`GopayErrorCode`),
the `message`, and when they apply `httpStatus`, `chargeState` and `gatewayError`. Every code, with its causes and
what to do about it, is in `ERROR_CODES.md` of the native SDKs, the same list on both platforms:
[iOS](https://github.com/gopaycommunity/gopay-ios-sdk/blob/master/sdk/docs/ERROR_CODES.md),
[Android](https://github.com/gopaycommunity/gopay-android-sdk/blob/master/sdk/docs/ERROR_CODES.md). The bridge sends
native errors to JS as data, since a rejected Expo promise carries only a code and a message. An unexpected failure
of the bridge itself is a plain `Error` (an Expo error whose `code` starts with `ERR_`), never a `GopayError`. What to
do after a `NETWORK_*` code during a payment is under [After a network error](#after-a-network-error).

`initialize` on Android throws `CONFIG_006` at once for a development base URL the HTTP client refuses; on iOS the
first request fails with it.

Before `initialize`, both platforms answer alike: `getPaymentSession` returns `null`, `closeAllPaymentSessions`
and `close()` do nothing, a call on a session fails with `AUTH_013` and `startPaymentSession` with `CONFIG_001`.
(The Android SDK itself would throw `CONFIG_001` for all of them; the bridge answers as the iOS SDK does.)

On Android, `initialize` hands the SDK the current Activity when there is one, otherwise the application Context;
the SDK then learns the screen in front at its next `onResume`.

### Error callback

`errorCallback` in the config gets each error the native SDK reports, once, for central logging:

```ts
GopaySDK.initialize({ environment: 'sandbox', clientId, shareableKey, errorCallback: (error) => log(error) });
```

- The error is also thrown by the call as usual; the callback does not replace catching it. It comes as an
  event, so it may arrive a moment after the call has thrown.
- Not every `GopayError` a call throws reaches it. The native SDKs leave out `PAYMENT_007` and `PAYMENT_011`,
  which are outcomes of a payment window rather than failures. The errors the bridge makes itself never reach it:
  `AUTH_013` of a closed handle or of a session the native SDK no longer has, and `VALIDATION_007` of an unknown
  `threeDSMode`. On Android a failed `initialize` (`CONFIG_006`) reaches the callback of that config; on iOS
  `initialize` does not fail and the first request reports it.
- Each `initialize` replaces the callback; one without `errorCallback` removes it. An error the native SDK
  reports just before a second `initialize` replaces the callback may reach neither callback; the call throws it
  all the same. A callback that throws is logged with `console.error`. After a reload, call `initialize` again:
  until then no callback is set in JS.
- The callback never changes what `initialize` does with the open sessions: a second `initialize` with the same
  connection keeps them, with a callback or without one.

### After a network error

A `NETWORK_*` code means the request got no usable answer from the gateway, not that the payment failed. Do not start
the payment again: read first where it stands, with `getChargeState()` or `getPaymentOutcome()`. What it means
depends on the call that threw it.

- **`awaitChargeState` or `getChargeState`, after the charge call returned.** The charge reached the gateway and its
  result is not known yet. Read the state again once the connection is back, and do not offer a new payment: the
  customer may already have paid. If the app cannot get through, your backend learns the result from the webhook.
- **The charge call itself** (`chargeWithEncryptedCard`, `chargeWithCardToken`, `chargeWithWallet`). Before it sends
  the charge, the native SDK fetches the browser data and, when the payment token has expired, a new token, so the
  error may come from before the charge went out.
  - **With an HTTP status** (`NETWORK_002` for a 4xx, `NETWORK_003` for a 5xx) the gateway answered, and its message
    says why. After a 5xx, read `getChargeState()` before anything else: the charge may exist. `PAYMENT_013` means a
    charge already exists on the payment: do not charge again, follow that charge with `awaitChargeState` or
    `getPaymentOutcome()`. `PAYMENT_012` means the payment does not exist for this session.
  - **Without an HTTP status** (`NETWORK_001`, `NETWORK_004`, `NETWORK_005`, `NETWORK_007`) the charge may not have
    gone out, or it reached the gateway and the answer was lost. Read `getChargeState()`: a charge state means the
    charge exists, so follow it as above; `PAYMENT_012` means no charge exists.

```ts
/** Whether the payment has a charge, after the charge call ended with a NETWORK_* code. */
async function chargeExists(session: PaymentSession): Promise<boolean> {
  try {
    await session.getChargeState();
    return true;
  } catch (error) {
    if (error instanceof GopayError && error.code === 'PAYMENT_012') return false; // no charge
    throw error; // anything else, such as still being offline, does not tell
  }
}
```

`getPaymentOutcome()` answers the same question in one read and says more: `'NOT_CHARGED'` on a payment that is
`'CREATED'` or `'PAYMENT_METHOD_CHOSEN'` means no charge exists, `'UNDECIDED'` with a `charge` that one exists and is
still being decided, so follow it with `awaitChargeState`, and `'PAID'`, `'DECLINED'` or `'NOT_CHARGED'` on a
`'CANCELED'` or `'TIMEOUTED'` payment that the payment is over.

When no charge exists after a code without an HTTP status, charge again with the same JWE while it is within its 10
minutes: no charge used it, and `submitCardForm` has emptied the form, so this spares the customer typing the card
again. Charge on the same session, or on a handle from `startPaymentSession` with the same `paymentId` and
`paymentSecret`. Keep the JWE in memory only until a charge exists, and never log it. Once the 10 minutes are over,
or when the gateway answered the charge with an error, have the customer enter the card again.

---

## Environments

| `environment` | Gateway | For |
| --- | --- | --- |
| `'sandbox'` | `https://gw.sandbox.gopay.com/gp-gw/api/4.0/` | Integration and testing; no money moves |
| `'production'` | `https://gate.gopay.com/gp-gw/api/4.0/` | Live payments |
| `{ development: baseUrl }` | the address you pass | A gateway GoPay gave you that is neither |

`'sandbox'` and `'production'` carry their own hosts. A development address must be an absolute `http` or `https`
URL; one the native SDKs refuse fails with `CONFIG_006`, on Android at `initialize` and on iOS at the first request.
Your backend and the app must use the same gateway: a payment exists only on the gateway it was created on, and the
sandbox and production have their own keys. An `initialize` with another environment closes the open sessions. On
Android the environment also decides where `isWalletAvailable()` asks Google Pay (`TEST` unless it is
`'production'`).

## Testing on the sandbox

The sandbox is `environment: 'sandbox'`, with its host in the table above; it moves no money. GoPay's
[test card table](https://help.gopay.com/en/articles/16847061-making-payments-in-the-test-environment) lists cards for
its test environment; any CVV and any expiry in the future work there. These cards were tried with this package:

| Card | Result on the sandbox |
| --- | --- |
| `4444 4444 4444 4448`, expiry `12/28`, CVV `123` | The charge ends `'SUCCEEDED'`, without a 3-D Secure challenge |
| `4000 0000 0000 0002`, expiry `12/28`, CVV `123` | The charge ends `'FAILED'`: `awaitChargeState` throws `PAYMENT_006`, and `getPaymentOutcome()` answers `'DECLINED'` |

The sandbox asks for a 3-D Secure challenge only now and then, and the test card table says nothing about it. GoPay
told us that the card `5443 2280 0024 0128` (expiry `12/28`, CVV `123`) gets a challenge on a payment of more than
800 CZK or 30 EUR; in our checks the gateway still let most such payments through without one: in runs of the native
SDKs on 26 November 2026, 2 payments out of 16 got a challenge. The challenge is the page of GoPay's ACS simulator,
with buttons for a fully authenticated payment (pay), a partially authenticated one, and an unauthenticated one
(cancel). In production the challenge comes when the card's issuer asks for it.

**Wallets on the sandbox.** Apple Pay on the sandbox works only on a device signed in with an Apple sandbox tester
account; the iOS Simulator shows the sheet but gives an empty token, and the call ends with `PAYMENT_003` (see
[Setting up Apple Pay](#setting-up-apple-pay)). Google Pay needs no setup on the sandbox: the gateway answers with
Google's `TEST` environment, and the sheet shows test cards on a device or an emulator with Google Play and a Google
account (see [Setting up Google Pay](#setting-up-google-pay)).

## Security: what your app must do

- **Keep the client secret on your server.** Not in the app, its JavaScript bundle (`EXPO_PUBLIC_` variables end up
  in it) or version control. The app needs only `clientId` and `shareableKey`.
- **Use `payment_secret` only for `startPaymentSession`.** Do not store it, log it or put it in a URL. The package
  never logs it and never returns it to JS (`PaymentDetails` has no secret). A payment in progress does not survive
  the app being terminated: keep only the payment's `id`, and ask your backend for the payment's state when the app
  comes back.
- **Do not log the JWE or a card token.** Charge the JWE in the app, or send it to your backend to save the card
  (`POST /cards/tokens`), at once: it is single-use and valid for 10 minutes.
- **Let the card form collect the card.** No card data crosses into JS: the card number, the expiry and the CVV stay
  in the native SDK, and the form gives JS only its height, its validity and the submit flag. The package has no way
  to pass a card from JS. According to the GoPay guide, an integration of this kind qualifies for PCI DSS SAQ-A, and
  the merchant's code must not collect card data itself or build the JWE: the GoPay client SDK is the only supported
  source of a JWE.
- **Ship release builds with debug off.** Pass `debugLoggingEnabled: __DEV__`, as the [Quick start](#quick-start)
  does, so that no release build writes the native SDKs' debug output to the device log.
- **Keep the form's screen protection.** On Android the form sets `FLAG_SECURE` on the app's window while it is
  mounted, except in a debuggable build: no screenshots or recordings of the app then. Do not clear the flag while
  the form is on screen, for example with a library that switches screenshots back on. On iOS the form covers itself
  in the app switcher and while the screen is recorded (see [Card form](#card-form)).
- **Use the package as released.** Do not fork or patch it, and keep it current: security fixes of the package and
  of the native SDKs reach your app only through released versions.

The native SDKs' READMEs say more in their security notes: what third-party keyboards see, the operational data the
SDK sends GoPay and how to reflect it in your privacy notice, the App Store privacy details and the Google Play Data
safety form, and the PCI DSS scope
([iOS](https://github.com/gopaycommunity/gopay-ios-sdk#security-notes),
[Android](https://github.com/gopaycommunity/gopay-android-sdk#security-notes)). They apply to an app with this
package as they do to a native app.

## API reference

[`docs/api`](docs/api/README.md) is the reference of every type and call the package exports, generated from its
TypeScript types and their comments with TypeDoc (`npm run docs:api`). This README explains how the calls fit
together; the reference has each signature and option.

---

## Running the example app

The example app in `example/` uses the package straight from the repository root. It is a demo of the same kind as
the native SDKs' demos: a checkout that shows how an app uses the SDK from opening to the result of the payment, and
a console for calling each method by hand. Its `ios/` and `android/` folders are generated by `expo prebuild` and
are not checked in.

### Configuration

The app reads the gateway and the merchant from `example/.env.local`, which git ignores. Copy
`example/.env.example` to `example/.env.local` and fill in the keys of your GoPay sandbox test merchant:
`EXPO_PUBLIC_GOPAY_CLIENT_ID` and `EXPO_PUBLIC_GOPAY_SHAREABLE_KEY` for the SDK, and
`EXPO_PUBLIC_GOPAY_CLIENT_SECRET` and `EXPO_PUBLIC_GOPAY_GOID` (the GoID of the test eshop) for the merchant backend
simulator. `EXPO_PUBLIC_GOPAY_BASE_URL` stays empty for the sandbox; the production address points the app at
production, where every payment is real, and any other `http(s)://` address at a development gateway. If you keep
the values in a properties file with the keys `gopay.demo.baseUrl`, `gopay.demo.clientId`, `gopay.demo.shareableKey`,
`gopay.demo.clientSecret` and `gopay.demo.goid` (`~/.gopay-demo-config-backup/local.properties.sandbox`), the script
writes `.env.local` from it and prints only which keys it set:

```bash
example/scripts/env-from-backup.sh sandbox
```

Expo inlines the values into the JS bundle when it is built, so another environment is another `.env.local` and a
new build. Gradle does not see a change of `.env.local`: for a Release build of Android, run
`./gradlew app:assembleRelease --rerun-tasks` in `example/android` (`npx expo run:android` passes no Gradle flags). The main
menu and the console show the environment and its host. Without `.env.local` the app says so and still runs; the
console's calls then answer what the SDK answers without keys.

**Every build of the example carries the client secret** in its JS bundle. Never share or upload one (an APK, an
IPA, TestFlight, Google Play), and delete `.env.local` when you are done; deleting it does not take the secret out of
a build that already exists.

**The client secret does not belong in an app.** `example/MerchantBackendSimulator.ts` creates the payment with the
merchant's `client_credentials` because the example has no server of its own; in an app the merchant's server
creates the payment and hands the app only `paymentId`, `paymentSecret` and the payment's return URL.

```bash
npm install
cd example
npm install
npx expo prebuild --clean
npx expo run:ios       # or run:android; add --configuration Release / --variant release
```

The app follows the system's light or dark mode (`"userInterfaceStyle": "automatic"`), and every screen takes its
colors from `useColorScheme()` (`example/palette.ts`); the card forms stay on their default theme and follow the mode
by themselves (see [the theme](#card-form-props)).

### Main menu

The menu opens the demo checkout and the developer console, and sets what every payment of the app is charged with:
the `challengePreference` (`Auto`, `Challenge`, `No challenge`), the 3DS mode of `awaitChargeState` (`automatic` or
`manual`) and, on the sandbox only, the amount: 1 Kč, or 1 000 Kč for a 3DS challenge (the sandbox asks for one only
with a challenge card and an amount over 800 CZK, and not every time). Elsewhere every payment is 1 Kč.

### Demo checkout

`example/DemoCheckout.tsx` is the file to read for how an app puts the SDK together. The checkout follows the web
checkout and the native demos:

1. When it opens, it calls `initialize`, has the simulator create the payment and starts its session; the pay button
   never creates a payment.
2. The shopper picks a method: the card, typed into `PaymentCardForm`; Apple Pay or Google Pay, offered only when
   `isWalletAvailable` answers `true` as the checkout opens (as in the native demos), while the wallet's
   configuration for the payment is fetched from the gateway only by `chargeWithWallet` after the tap; or the bank
   transfer, whose details and QR code come from `getQrPaymentInfo('png')` and charge nothing.
3. Paying calls `submitCardForm` and `chargeWithEncryptedCard` (or `chargeWithWallet`) with the menu's
   `challengePreference`, then `awaitChargeState`, which runs the 3DS challenge in `automatic` mode; in `manual` mode
   the checkout opens it with `handle3dsVerification`. The `manual` mode in the checkout is the example's own: the
   native demos' checkouts have only the automatic one.
4. The result screen shows the payment paid, declined or pending (with Refresh), and the charge as JSON under
   Developer details. After a decline the checkout closes the session and opens a new payment at once. A charge
   whose answer was lost, or a 3DS challenge that closed, is read with `getPaymentOutcome` before anything is offered
   again.

Leaving the checkout closes its session; a payment left unpaid times out on the gateway. Sandbox test cards: GoPay's
test card table (see [Testing on the sandbox](#testing-on-the-sandbox)), for example `4444 4444 4444 4448` (12/28,
CVV 123) without a challenge; `5443 2280 0024 0128` with 1 000 Kč gets one now and then, as GoPay told us.

### Developer console

The console has a button for each call and shows its answer as JSON. The answers never show a payment secret or the
customer's e-mail and phone number (`(hidden)`), and the JWE only by its length and parts. `create payment
(simulator)` creates a payment and fills in `paymentId` and `paymentSecret`, which can also be typed in by hand.

For the session handles it also has a checkout that starts the session in an effect as shown above, mounted inside
`<StrictMode>` with a numbered log of every effect run (`mount checkout (Strict Mode)`, `unmount checkout`,
`checkout: getStatus`); `two starts at once` and `close both` for two concurrent starts of one payment; and
`initialize (other connection)`, which changes only the request timeout, so the native SDK closes every session and
the handles answer `AUTH_013`. Strict Mode runs effects twice only in a development (Debug) build; in a Release
build the checkout runs its effect once. Leaving the console closes the handles it holds.

The card charge section pays with the card from the form or with a card token, with a switch for
`challengePreference` and one for `threeDSMode` of its own; in `'manual'` mode it passes the address of
`onActionRequired` to `handle3dsVerification` and logs how the challenge ended. `tokenize the card from the form
(simulator)` turns the card in the form into a card token, as a merchant's server does to save a card, and puts it
in the card token field.

The same section has the wallet: a `pay with Apple Pay` or `pay with Google Pay` button, shown when
`isWalletAvailable` answered `true` (checked when the section mounts and by the `isWalletAvailable` button; on
Android check again after `initialize`), and `chargeWithWallet anyway`, which calls it whatever the device answered.
When `chargeWithWallet` throws, the log shows `getChargeState` too. `app.json` sets the config plugin with
`merchant.com.gopay.sdk`, the Merchant ID of the native SDK's demo; Apple Pay on an iPhone also needs the example
signed with a team whose App ID has Apple Pay with that Merchant ID.

The card form section shows `PaymentCardForm` with the id `checkout` (in `<StrictMode>` too), buttons for
`submitCardForm`, `submitCardFormWithMetadata` and `clearCardFormData`, and one that unmounts and mounts the form
again. `submitCardFormWithMetadata` shows what the BIN lookup found out about the card in a Card details panel and
in one line of the output (scheme, corporate, brand, service type, issuer and its country), never the card itself.
Switches under the form set its `theme` (the default or one with all 28 keys), `locale` (`xx` is the custom
locale `initialize (customLocales xx)` registers), `validation`,
`allowsAutofill` and a driven `submitAttempted`, and the line under it shows `onValidityChange` and
`onSubmitAttemptedChange`. Type the card into the form by hand; the result shows only the length of the JWE and
how many parts it has, never the JWE itself.

The `keyboard checkout` button opens, in place of the console (its card form and a mounted Strict Mode checkout
unmount, and mount again when the screen closes), a checkout screen of its own for the keyboard, the focus, screen readers, right
to left and the text size: a `ScrollView` with content above the form (and a `TextInput`), the form low on the
screen and a pay button under it, set up as [Keyboard, focus and accessibility](#keyboard-focus-and-accessibility)
recommends. Switches turn the `KeyboardAvoidingView` and (on iOS) `automaticallyAdjustKeyboardInsets` off and on,
step `keyboardDismissMode` through its values, unmount the form (leaving a text or a `TextInput` with `autoFocus`
in its place), change its theme and put it under a view with
`direction: 'rtl'`; buttons call `Keyboard.dismiss()` and `clearCardFormData`. For right to left across the whole
app, `forceRTL(true)` sets `I18nManager.forceRTL`: close the app and open it again for it to apply, and
`forceRTL(false)` the same way back (or switch the device to Arabic or Hebrew). For the text size, set the largest
size in the device's settings (iOS: Accessibility › Display & Text Size › Larger Text; Android: Display › Font size,
which restarts the screen). On Android, the system back from this screen returns to the console.

If CocoaPods fails during prebuild, run it with `LANG=en_US.UTF-8`.

The package's TypeScript compiles to `build/` on `npm install`. After changing `src/`, run `npm run build` in the
repository root (or `npx tsc --watch`) so that Metro picks up the change.

---

## Development

```bash
npm run lint
npm run typecheck
npm test
```

Bitbucket Pipelines (`bitbucket-pipelines.yml`) runs two steps side by side on every pull request and every push
to `master`, then the SonarCloud analysis with its quality gate, and syncs `master` to GitHub only after all of them
passed:

- **Lint, typecheck, test and package** (`node:22`): the commands above, the lint failing on any warning, then
  `npm run build` and `node scripts/check-pack.mjs`, which fails when `npm pack` would publish a file outside the
  package (tests, `example/`) or leave out one it needs, and last `npm run docs:api` with
  `git diff --exit-code`, which fails when the [API reference](#api-reference) generated from `src/` differs from
  the one in `docs/api`. After changing a public
  type or its comment, run `npm run docs:api` and commit `docs/api` with it.
- **Build the Android example** (`cimg/android:2025.04` with Node 22): the JVM tests of the bridge's Kotlin
  (`android/src/test`), then a release build of `example/` for one ABI,
  without `example/.env.local`. It takes about 18 minutes, so a pull request runs it only when it changes
  `android/`, `example/`, `app.plugin.js`, `expo-module.config.json`, the package manifests, the pipeline itself or
  one of the JS sources those tests read (`src/models.ts`, `src/cardForm.ts`, `src/envelope.ts`,
  `src/GopayError.ts`); `master` always builds.
- **sonar**: SonarCloud (`sonar-project.properties`) with the coverage of the Jest tests; the Kotlin and Swift of the
  bridge are analysed but left out of the coverage.

The same locally, from the repository root:

```bash
npm ci && npm ci --prefix example
npm run lint -- --max-warnings 0 && npm run typecheck && npm test -- --ci --coverage && npm run build && node scripts/check-pack.mjs
npm run docs:api && git add --intent-to-add docs/api && git diff --exit-code --stat -- docs/api
cd example && npx expo prebuild --platform android --no-install
cd android && ./gradlew :gopaycz-gopay-react-native-sdk:testDebugUnitTest
./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The pipeline builds the example without `example/.env.local`. A local build takes that file when it is there and
puts its values, the client secret included, into the APK.

Bitbucket cannot build for iOS, so the GitHub mirror does: after every sync of `master`, the workflow
`.github/workflows/ios-build.yml` builds `example/` in Release for the iOS simulator on a macOS runner (`macos-26`,
Node 22.23.5 as in the Bitbucket pipeline, Xcode not pinned and logged), without `example/.env.local` and without
signing, and then runs the XCTest cases of the bridge's Swift (`ios-tests/`) on a simulator. It is a net after merge, not a check of pull requests, which never reach the mirror. When the build or the tests fail,
the workflow opens an issue labelled `ci-failure` (or comments on the open one), which notifies everyone watching the
repository, and closes it when a later run passes. It can also be started by hand from the Actions tab. The workflow needs no secrets; the
default token only reads, and only its `notify` job may write issues.

The same locally on a Mac, from the repository root (`LANG=en_US.UTF-8`, or CocoaPods fails):

```bash
npm ci && npm ci --prefix example
cd example && LANG=en_US.UTF-8 npx expo prebuild --platform ios
cd ios && xcodebuild build -workspace GoPayRNSDKExample.xcworkspace -scheme GoPayRNSDKExample -configuration Release -destination 'generic/platform=iOS Simulator' ARCHS=arm64 CODE_SIGNING_ALLOWED=NO
```

Run it from a clean clone, or prebuild with `--clean`: an `example/ios` from an older prebuild may build where a new
one does not. A local build takes `example/.env.local` when it is there, as on Android.

The tests of the bridge's Swift are a Swift package of their own and need neither the example nor `pod install`:

```bash
cd ios-tests && xcodebuild test -scheme GopayBridgeTests-Package -destination 'platform=iOS Simulator,name=iPhone 17,OS=latest'
```

They compile `ios/Bridged.swift` and `ios/PaymentCardFormProps.swift`, the two files without Expo, against the native
iOS SDK alone. Both native test suites read the names JS uses from `src/`, so they run only in a checkout of this
repository; neither is part of the npm package.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) with a Jira reference,
for example `feat: expose the native SDK version GPMOB-162`. A commit hook checks them.

### Releasing

A release is one manual step on Bitbucket, as in the native SDKs; nothing is published from a developer's machine
and no npm token exists anywhere. The one exception is the very first version: the package's owner creates the
package on npm once by hand, because a trusted publisher can be set up only for a package that exists.

1. **Bitbucket.** In the pipeline of the newest commit on `master`, after its checks and its sync passed, someone
   with write access starts the manual step **release**. semantic-release
   ([`release.config.js`](release.config.js)) computes the version from the commit types since the last tag (`fix`
   a patch, `feat` a minor, a breaking change a major; `docs`, `ci`, `refactor` and the like release nothing),
   writes it into `package.json` and `package-lock.json`, writes `CHANGELOG.md`, commits them as
   `chore(release): X.Y.Z [skip ci]` and tags that commit `X.Y.Z`. It publishes nothing. In the pipeline of an older
   commit it releases nothing.
2. **Sync release to GitHub** pushes the release commit to `master` on the mirror and the tag on its own
   ([`scripts/publish-wait.sh`](scripts/publish-wait.sh)), then waits until npm has the version and fails when it
   does not come, or earlier when the run on GitHub failed or did not publish. Only the release commit this pipeline
   made goes out; a newer `master` waits for its own pipeline. When the step released nothing, it checks that npm
   has the newest release tag.
3. **GitHub.** The tag starts [`npm-publish.yml`](.github/workflows/npm-publish.yml): a `build` job checks out the
   tag, checks that `package.json` has its version, builds, runs `scripts/check-pack.mjs` and packs the `.tgz`; a
   `publish` job in the environment `npm` publishes that `.tgz` with trusted publishing (OIDC, with provenance). It
   never publishes over a version that is on npm already, and never moves `latest` back to a lower version. After
   it, [`github-release.yml`](.github/workflows/github-release.yml) creates the GitHub release with the version's
   section of `CHANGELOG.md`, or opens a `ci-failure` issue when it cannot.

The publish is **armed** by the repository variable `GOPAY_NPM_PUBLISH` on the mirror. Until it is `true`, a run
builds and checks the package, leaves the `.tgz` as an artifact of the run and says in a warning that it published
nothing; the Bitbucket step then fails, because the run's publish job did not run and npm does not have the
version.

**Dry run.** On the mirror, Actions → *Publish to npm* → *Run workflow*, any tag `X.Y.Z` with *dry run* checked
(the default) builds, checks and packs the package and runs `npm publish --dry-run` without the registry. It can
run from any branch or tag and publishes nothing.

**After a failed publish** (the Bitbucket step **Sync release to GitHub** is red): read the run it links. When the
cause is fixed on the mirror (the environment, the trusted publisher, the variable, an outage of npm), start
*Publish to npm* by hand: under *Use workflow from* pick the **tag** `X.Y.Z`, enter the same tag, uncheck *dry run*.
The environment `npm` deploys only from a tag, and it is matched against the ref the run started from, so a run
from `master` is refused. A run by hand takes the workflow as it is in that tag, so a mistake in the workflow itself
is fixed only by a new release. Running the Bitbucket step again publishes nothing, since the mirror has the tag
already and a tag pushed again starts nothing; once npm has the version, it passes. A publish started by hand gets
no GitHub release by itself: run *GitHub release* by hand with the tag afterwards. When the cause is in the code, fix
it with a `fix:` commit, which releases the next patch; a published version is never changed. To publish an older
version without moving `latest`, run the workflow from its tag with another dist-tag, for example `legacy`.

## License

[MIT](LICENSE)
