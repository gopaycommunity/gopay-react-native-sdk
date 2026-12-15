# Interface: ChargePaymentResponse

A charge of the payment, as the charge calls and `getChargeState` return it.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-id"></a> `id` | `readonly` | `string` | - |
| <a id="property-state"></a> `state` | `readonly` | [`ChargeState`](TypeAlias.ChargeState.md) | - |
| <a id="property-paymentinstrument"></a> `paymentInstrument?` | `readonly` | [`PaymentInstrumentData`](Interface.PaymentInstrumentData.md) | - |
| <a id="property-action"></a> `action?` | `readonly` | [`ChargeAction`](Interface.ChargeAction.md) | The 3DS challenge, while the state is `'ACTION_REQUIRED'`. |
| <a id="property-failreason"></a> `failReason?` | `readonly` | `string` | Why the charge failed, when the gateway sends a reason. |
