# Interface: QrPaymentDetails

What `PaymentSession.getQrPaymentInfo` resolves with: the transfer's details and its QR images.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-amount"></a> `amount` | `readonly` | `number` | In the currency's minor units. |
| <a id="property-currency"></a> `currency` | `readonly` | [`Currency`](TypeAlias.Currency.md) | - |
| <a id="property-recipient"></a> `recipient` | `readonly` | [`QrRecipient`](Interface.QrRecipient.md) | - |
| <a id="property-qrcode"></a> `qrCode` | `readonly` | [`QrCodeList`](Interface.QrCodeList.md) | - |
