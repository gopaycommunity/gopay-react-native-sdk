# Interface: AwaitChargeOptions

Options of `PaymentSession.awaitChargeState`, `AwaitChargeOptions` of the native SDKs. Every
option left out takes the native default.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-intervalms"></a> `intervalMs?` | `readonly` | `number` | How long after one answer the next read goes out, in milliseconds. Default 1000. |
| <a id="property-initialtimeoutms"></a> `initialTimeoutMs?` | `readonly` | `number` | How long the charge may stay undecided before the call fails with `PAYMENT_007`, in milliseconds from the call. Default 30000. The first 3DS address the charge reports lifts it: in `'automatic'` mode it starts again once the challenge is over, in `'manual'` mode it stays lifted, and the call then waits until the gateway decides the charge or the session closes. |
| <a id="property-threedsmode"></a> `threeDSMode?` | `readonly` | [`ThreeDSMode`](TypeAlias.ThreeDSMode.md) | Default `'automatic'`: the native SDK opens the 3DS challenge itself and polls on after it. `'manual'`: the call only reports the address through `onActionRequired` and polls on; the app opens the challenge, with `PaymentSession.handle3dsVerification`. Any other value than these two rejects the call with `VALIDATION_007`. |
| <a id="property-returnurl"></a> `returnUrl?` | `readonly` | `string` | The `callback.return_url` the payment was created with, where the automatic 3DS challenge ends. Without a usable one (missing, not `http(s)` or without a host) the native SDK waits for `GopaySDK.chargeReturnUrl` instead. |
| <a id="property-onstatechange"></a> `onStateChange?` | `readonly` | (`charge`) => `void` | Called with every charge state the call reads, the last one included, before the call resolves or rejects. An exception it throws is logged with `console.error` and does not end the call. |
| <a id="property-onactionrequired"></a> `onActionRequired?` | `readonly` | (`redirectUrl`) => `void` | Called once for each new `action.redirectUrl` the charge reports, before the call settles. In `'automatic'` mode the native SDK opens the challenge without waiting for it, so the challenge may be on screen already when it runs; in `'manual'` mode the challenge is the app's to run, with `PaymentSession.handle3dsVerification`. Each address comes once: keep it if the challenge may have to open again. An exception it throws is logged with `console.error` and does not end the call. |
