# Interface: PaymentSession

A payment-scoped session, `PaymentSession` of the native SDKs. In JS it is only a handle on the
session the native SDK keeps under `paymentId`; several handles may share one session. A call on
a closed handle, or on a session the native SDK no longer has, fails with `AUTH_013`.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-paymentid"></a> `paymentId` | `readonly` | `string` | The payment's `id`, as passed to `GopaySDK.startPaymentSession`. |

## Methods

### getStatus()

```ts
getStatus(): Promise<PaymentDetails>;
```

Reads the payment as the gateway reports it (`GET /payments/{id}`), without its secret.

#### Returns

`Promise`\<[`PaymentDetails`](Interface.PaymentDetails.md)\>

***

### getPaymentOutcome()

```ts
getPaymentOutcome(): Promise<PaymentOutcome>;
```

Reads the payment once and says how it stands, without waiting: `'PAID'`, `'DECLINED'`,
`'UNDECIDED'` (wait for the charge with `awaitChargeState`) or `'NOT_CHARGED'`. Use it where
the app needs an answer now: back from the background during a payment, or after a charge
call ended with a network error. It is for the screen the user sees; the notification to your
backend settles the order. Rejects with `PAYMENT_012` when the payment does not exist.

#### Returns

`Promise`\<[`PaymentOutcome`](Interface.PaymentOutcome.md)\>

***

### chargeWithEncryptedCard()

```ts
chargeWithEncryptedCard(jwe, options?): Promise<ChargePaymentResponse>;
```

Charges the payment with the JWE of a card, the one `GopaySDK.submitCardForm` returned. The
gateway takes each JWE once. Read the result with [PaymentSession.awaitChargeState](#awaitchargestate).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `jwe` | `string` |
| `options?` | [`ChargeOptions`](Interface.ChargeOptions.md) |

#### Returns

`Promise`\<[`ChargePaymentResponse`](Interface.ChargePaymentResponse.md)\>

***

### chargeWithCardToken()

```ts
chargeWithCardToken(cardToken, options?): Promise<ChargePaymentResponse>;
```

Charges the payment with a permanent card token your backend got from the gateway. Read the
result with [PaymentSession.awaitChargeState](#awaitchargestate).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cardToken` | `string` |
| `options?` | [`ChargeOptions`](Interface.ChargeOptions.md) |

#### Returns

`Promise`\<[`ChargePaymentResponse`](Interface.ChargePaymentResponse.md)\>

***

### chargeWithWallet()

```ts
chargeWithWallet(options?): Promise<ChargePaymentResponse>;
```

Pays with the device's wallet, Apple Pay on iOS and Google Pay on Android, in one call: the
native SDK fetches the wallet's configuration for this payment from the gateway, shows the
sheet, and charges the token the sheet returns. The token never leaves the native SDK. Read
the result with [PaymentSession.awaitChargeState](#awaitchargestate), as after a card charge.

Show the wallet button by `GopaySDK.isWalletAvailable()`; a payment the wallet cannot pay
then fails here, before a charge exists, and the payment and its session stay usable.

Rejects with `PAYMENT_011` when the user closes the sheet without paying (nothing is charged;
`getChargeState` then rejects with `PAYMENT_012`), `PAYMENT_004` when the wallet cannot be used
(on iOS also when the app's Apple Pay entitlement lacks the Merchant ID the gateway sends),
`PAYMENT_003` for a token the SDK cannot use (the iOS Simulator returns an empty one; on
Android any other failure of the sheet, and a call with no screen of the app in front) and
`PAYMENT_009` while another wallet sheet is open. A charge that fails keeps its own code.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`ChargeOptions`](Interface.ChargeOptions.md) |

#### Returns

`Promise`\<[`ChargePaymentResponse`](Interface.ChargePaymentResponse.md)\>

***

### getChargeState()

```ts
getChargeState(): Promise<ChargePaymentResponse>;
```

Reads the charge once (`GET /payments/{id}/charge`). Rejects with `PAYMENT_012` while the
payment has no charge, for example after a wallet sheet closed without paying.

#### Returns

`Promise`\<[`ChargePaymentResponse`](Interface.ChargePaymentResponse.md)\>

***

### awaitChargeState()

```ts
awaitChargeState(options?): Promise<ChargePaymentResponse>;
```

Polls the charge until it is decided, running a 3DS challenge on the way in `'automatic'`
mode, and resolves with the charge once it is `'SUCCEEDED'`. A `'FAILED'` charge rejects with
`PAYMENT_006`, one still undecided after `initialTimeoutMs` with `PAYMENT_007`, both with the
charge as `chargeState`. A 3DS challenge the user closes rejects with `PAYMENT_011`; a time that
is not positive, or a `threeDSMode` that is neither `'automatic'` nor `'manual'`, with
`VALIDATION_007` before anything is read. Every callback of `options` has run before the call
settles.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `options?` | [`AwaitChargeOptions`](Interface.AwaitChargeOptions.md) |

#### Returns

`Promise`\<[`ChargePaymentResponse`](Interface.ChargePaymentResponse.md)\>

***

### handle3dsVerification()

```ts
handle3dsVerification(params): Promise<void>;
```

Opens the 3DS challenge at `redirectUrl` in the native SDK's own screen and resolves once the
challenge is answered. For `awaitChargeState` in `'manual'` mode, which only reports the address
(`onActionRequired`); in `'automatic'` mode the SDK opens it itself. Resolving says that the
challenge came back, not that the payment went through: the wait that runs, or `getChargeState`,
tells.

`redirectUrl` is the `action.redirectUrl` of the charge. One that is not an `http(s)://` address
rejects with `PAYMENT_010` before anything opens, and so does a challenge that never reached the
user. A challenge the user closes rejects with `PAYMENT_011`; the charge may still be through.
One challenge runs at a time in the app: a call while another is open, one that
`awaitChargeState` opened in `'automatic'` mode too, rejects with `PAYMENT_008`.

On Android the call waits, without a limit, for a screen of the app to be in front before it
opens the challenge; closing the session ends that wait with `AUTH_013`.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | [`Handle3dsVerificationParams`](Interface.Handle3dsVerificationParams.md) |

#### Returns

`Promise`\<`void`\>

***

### getQrPaymentInfo()

```ts
getQrPaymentInfo(format?): Promise<QrPaymentDetails>;
```

The details for paying the payment by bank transfer and its QR codes
(`GET /payments/{id}/qr-payment/info`), for the customer to scan with a banking app. Charges
nothing. `format` is the encoding of the images, `'png'` or `'svg'`; left out, the gateway's
default, PNG. Each image in `qrCode` is a base64 string. According to GoPay, requesting it
extends the payment's timeout to four days, and it is available only for payments in CZK and
EUR.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `format?` | [`QrCodeFormat`](TypeAlias.QrCodeFormat.md) |

#### Returns

`Promise`\<[`QrPaymentDetails`](Interface.QrPaymentDetails.md)\>

***

### close()

```ts
close(): Promise<void>;
```

Closes this handle for good. The native session, with its secret and token, closes with the
last open handle on it, so an effect's cleanup may always call it. Closing it again does nothing.

#### Returns

`Promise`\<`void`\>
