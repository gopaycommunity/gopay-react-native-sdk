# Interface: PaymentOutcome

What `PaymentSession.getPaymentOutcome` resolves with.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-outcome"></a> `outcome` | `readonly` | [`PaymentOutcomeValue`](TypeAlias.PaymentOutcomeValue.md) | - |
| <a id="property-payment"></a> `payment` | `readonly` | [`PaymentDetails`](Interface.PaymentDetails.md) | The whole payment, as `getStatus` returns it. |
| <a id="property-charge"></a> `charge?` | `readonly` | [`ChargePaymentResponse`](Interface.ChargePaymentResponse.md) | `payment.charge`, as the native `PaymentOutcome.charge`. |
