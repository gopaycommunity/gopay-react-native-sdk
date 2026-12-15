# GopaySDK

Entry point of the GoPay React Native SDK. Mirrors `GopaySDK` of the native iOS and Android SDKs.
Every failure of the SDK is thrown as a [GopayError](Class.GopayError.md).

## Variables

### version

```ts
readonly version: string;
```

The version of the native GoPay SDK this package links, `GopaySDK.version`
on iOS and Android.

***

### chargeReturnUrl

```ts
readonly chargeReturnUrl: string;
```

`https://gopay.com/sdk/charge-return`, the address the native SDKs
close the 3DS screen on when no usable `returnUrl` is given. A merchant without a website
creates the payment with it as `callback.return_url`.

## Methods

### initialize

```ts
readonly initialize: (config) => void;
```

Configures the SDK. Calling it again, as a reload does, is safe: with the same connection the
open sessions stay; with another one the native SDK closes them. On Android a development base
URL the HTTP client refuses throws `CONFIG_006` here; on iOS the first request fails with it.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`GopayConfig`](Interface.GopayConfig.md) |

#### Returns

`void`

#### Throws

[GopayError](Class.GopayError.md) `CONFIG_006` on Android, as above.

***

### startPaymentSession

```ts
readonly startPaymentSession: (params) => Promise<PaymentSession>;
```

Starts the session for a payment and resolves once the native SDK has it.

Unlike the native SDKs, a start for a payment that has a session already (after a reload, for
one) resolves with a handle on that session instead of throwing `AUTH_012`. JS asks the native
SDK first, so such a start sends nothing: its `paymentSecret` goes nowhere. The secret reaches
the gateway a second time in two cases only: when two starts of the same payment run at once,
as the two effect runs of React Strict Mode do, the second one sends its secret before the
native SDK answers `AUTH_012`, and then resolves with a handle too, unless the gateway refuses
that secret; and when `closeAllPaymentSessions` overlaps a start, which may have closed the
session the start opened, the start asks again and starts natively once more with its secret.

Each handle is closed on its own; the native session closes with the last one.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `params` | [`StartPaymentSessionParams`](Interface.StartPaymentSessionParams.md) |

#### Returns

`Promise`\<[`PaymentSession`](Interface.PaymentSession.md)\>

#### Throws

[GopayError](Class.GopayError.md) `AUTH_010` when the gateway refuses the pair, `CONFIG_001` before
  `initialize`, a `NETWORK_*` code when the gateway gives no usable answer.

***

### getPaymentSession

```ts
readonly getPaymentSession: (paymentId) => Promise<PaymentSession | null>;
```

A new handle on the session of `paymentId`, or `null` when the native SDK has none. The handle
counts as one of the session's handles: close it when done. Before `initialize` it answers
`null`.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `paymentId` | `string` |

#### Returns

`Promise`\<[`PaymentSession`](Interface.PaymentSession.md) \| `null`\>

#### Throws

[GopayError](Class.GopayError.md) An error the native SDK reports.

***

### closeAllPaymentSessions

```ts
readonly closeAllPaymentSessions: () => Promise<void>;
```

Closes every open session; every handle given out before answers `AUTH_013`. Before
`initialize` it does nothing.

#### Returns

`Promise`\<`void`\>

#### Throws

[GopayError](Class.GopayError.md) An error the native SDK reports.

***

### isWalletAvailable

```ts
readonly isWalletAvailable: () => Promise<boolean>;
```

Whether the device's wallet can pay: Apple Pay on iOS, Google Pay on Android. Use it to show
or hide the wallet button before [PaymentSession.chargeWithWallet](Interface.PaymentSession.md#chargewithwallet). Never rejects with a
`GopayError`: where the device cannot tell, the answer is `false`. A failure of the bridge itself
rejects as a plain error, like any call.

It checks the device only: whether the user has a card saved in the wallet is not checked (the
sheet lets them add one), and neither are the card networks of a particular payment. On iOS it
needs no `initialize`. On Android it asks Google Play services, in the environment the config
implies (`TEST` unless the environment is `'production'`), and answers `false` before
`initialize` and where Play services cannot be asked.

#### Returns

`Promise`\<`boolean`\>

***

### submitCardForm

```ts
readonly submitCardForm: (formId) => Promise<string>;
```

Encrypts the card the `PaymentCardForm` with `formId` holds into a JWE for the merchant's
backend. The card itself never reaches JS. On success the native SDK drops its copy of the
card and empties the form; a failure leaves the card as the user typed it. One submit runs
per form: a second call while it runs encrypts nothing again and gets the same JWE or the same
error, and the fields take no edit meanwhile.

Use the JWE promptly and for a single charge: the gateway accepts it once and within 10
minutes of its creation. Never log it.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `formId` | `string` |

#### Returns

`Promise`\<`string`\>

#### Throws

[GopayError](Class.GopayError.md) `VALIDATION_008` when no form is on screen under `formId` or its fields
  are empty, `VALIDATION_007` for an invalid card, `CONFIG_001` before
  `initialize`, and otherwise what the encryption ends with.

***

### submitCardFormWithMetadata

```ts
readonly submitCardFormWithMetadata: (formId) => Promise<EncryptedCardPayloadWithMetadata>;
```

`submitCardForm` that also returns what the gateway knows about the card (`CardMetadata`), for
showing the card or picking a flow; never let a payment depend on it. The lookup never fails
the call: when the gateway knows nothing about the card, or gives no answer within 3 seconds,
`cardMetadata` is missing and the JWE comes all the same. The call can therefore take up to 3
seconds longer; keep the pay button disabled until it returns.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `formId` | `string` |

#### Returns

`Promise`\<[`EncryptedCardPayloadWithMetadata`](Interface.EncryptedCardPayloadWithMetadata.md)\>

#### Throws

[GopayError](Class.GopayError.md) What `submitCardForm` throws, for the same reasons.

***

### clearCardFormData

```ts
readonly clearCardFormData: (formId) => void;
```

Drops the native SDK's copy of the card in the form with `formId` and empties its fields, for
when the user abandons the checkout while the form stays on screen. Never throws, and works
before `initialize` too. A form another one under the same `formId` covers is emptied too.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `formId` | `string` |

#### Returns

`void`
