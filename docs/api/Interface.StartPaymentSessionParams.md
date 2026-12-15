# Interface: StartPaymentSessionParams

What `GopaySDK.startPaymentSession` takes: the pair your backend got when it created the payment.

## Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-paymentid"></a> `paymentId` | `string` | The payment's `id` from your backend. |
| <a id="property-paymentsecret"></a> `paymentSecret` | `string` | The payment's `payment_secret` from your backend. Goes to the native SDK only and never comes back to JS. Do not store it, log it or put it in a URL. |
| <a id="property-scope"></a> `scope?` | `string` | OAuth scopes; the native default is `'payment:charge payment:read'`. |
