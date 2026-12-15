# Class: GopayError

## Extends

- `Error`

## Constructors

### Constructor

```ts
new GopayError(
   code, 
   message, 
   details?
): GopayError;
```

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `code` | \| `"AUTH_009"` \| `"AUTH_010"` \| `"AUTH_011"` \| `"AUTH_012"` \| `"AUTH_013"` \| `"NETWORK_001"` \| `"NETWORK_002"` \| `"NETWORK_003"` \| `"NETWORK_004"` \| `"NETWORK_005"` \| `"NETWORK_007"` \| `"CONFIG_001"` \| `"CONFIG_004"` \| `"CONFIG_006"` \| `"PAYMENT_003"` \| `"PAYMENT_004"` \| `"PAYMENT_006"` \| `"PAYMENT_007"` \| `"PAYMENT_008"` \| `"PAYMENT_009"` \| `"PAYMENT_010"` \| `"PAYMENT_011"` \| `"PAYMENT_012"` \| `"PAYMENT_013"` \| `"VALIDATION_007"` \| `"VALIDATION_008"` \| `"INTERNAL_001"` \| `"INTERNAL_003"` |
| `message` | `string` |
| `details?` | \{ `httpStatus?`: `number`; `chargeState?`: [`ChargePaymentResponse`](Interface.ChargePaymentResponse.md); `gatewayError?`: [`GopayGatewayError`](Interface.GopayGatewayError.md); \} |
| `details.httpStatus?` | `number` |
| `details.chargeState?` | [`ChargePaymentResponse`](Interface.ChargePaymentResponse.md) |
| `details.gatewayError?` | [`GopayGatewayError`](Interface.GopayGatewayError.md) |

#### Returns

`GopayError`

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-httpstatus"></a> `httpStatus?` | `readonly` | `number` | The HTTP status of the gateway's response, when the error comes from one. |
| <a id="property-chargestate"></a> `chargeState?` | `readonly` | [`ChargePaymentResponse`](Interface.ChargePaymentResponse.md) | The charge as it stood when the call failed, when the native error carries one. |
| <a id="property-gatewayerror"></a> `gatewayError?` | `readonly` | [`GopayGatewayError`](Interface.GopayGatewayError.md) | The gateway's error body, when the error comes from an HTTP response that has one. |
| <a id="property-code"></a> `code` | `readonly` | \| `"AUTH_009"` \| `"AUTH_010"` \| `"AUTH_011"` \| `"AUTH_012"` \| `"AUTH_013"` \| `"NETWORK_001"` \| `"NETWORK_002"` \| `"NETWORK_003"` \| `"NETWORK_004"` \| `"NETWORK_005"` \| `"NETWORK_007"` \| `"CONFIG_001"` \| `"CONFIG_004"` \| `"CONFIG_006"` \| `"PAYMENT_003"` \| `"PAYMENT_004"` \| `"PAYMENT_006"` \| `"PAYMENT_007"` \| `"PAYMENT_008"` \| `"PAYMENT_009"` \| `"PAYMENT_010"` \| `"PAYMENT_011"` \| `"PAYMENT_012"` \| `"PAYMENT_013"` \| `"VALIDATION_007"` \| `"VALIDATION_008"` \| `"INTERNAL_001"` \| `"INTERNAL_003"` | The shared error code, for example `'AUTH_013'`. The list is the one of the native SDK version this package pins (`gopayNativeSdkVersion`), so the native SDK never sends a code outside it. |
