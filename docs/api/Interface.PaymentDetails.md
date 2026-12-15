# Interface: PaymentDetails

The payment as the gateway reports it. The native `paymentSecret` is left out on purpose: the
bridge never sends a secret back to JS.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-id"></a> `id` | `readonly` | `string` | - |
| <a id="property-ordernumber"></a> `orderNumber` | `readonly` | `string` | - |
| <a id="property-state"></a> `state` | `readonly` | [`PaymentState`](TypeAlias.PaymentState.md) | - |
| <a id="property-amount"></a> `amount` | `readonly` | `number` | In the currency's minor units. |
| <a id="property-currency"></a> `currency` | `readonly` | [`Currency`](TypeAlias.Currency.md) | - |
| <a id="property-gatewayurl"></a> `gatewayUrl` | `readonly` | `string` | - |
| <a id="property-customer"></a> `customer` | `readonly` | [`PaymentCustomer`](Interface.PaymentCustomer.md) | - |
| <a id="property-charge"></a> `charge?` | `readonly` | [`ChargePaymentResponse`](Interface.ChargePaymentResponse.md) | - |
