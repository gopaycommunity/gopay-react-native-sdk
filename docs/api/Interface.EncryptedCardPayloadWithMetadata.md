# Interface: EncryptedCardPayloadWithMetadata

What `GopaySDK.submitCardFormWithMetadata` resolves with.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-encryptedpayload"></a> `encryptedPayload` | `readonly` | `string` | The JWE of the card, good for a single charge within 10 minutes. Never log it. |
| <a id="property-cardmetadata"></a> `cardMetadata?` | `readonly` | [`CardMetadata`](Interface.CardMetadata.md) | Missing when the gateway knows nothing about the card, or the lookup failed or took longer than 3 seconds. The payload is good either way. |
