# Interface: Handle3dsVerificationParams

What `PaymentSession.handle3dsVerification` takes.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-redirecturl"></a> `redirectUrl` | `readonly` | `string` | The `action.redirectUrl` of the charge, as `onActionRequired` reports it. |
| <a id="property-returnurl"></a> `returnUrl?` | `readonly` | `string` | The `callback.return_url` the payment was created with, where the challenge ends. Without a usable one (missing, not `http(s)` or without a host) the native SDK waits for `GopaySDK.chargeReturnUrl` instead, and then the payment has to be created with that address, or the screen never closes by itself. |
