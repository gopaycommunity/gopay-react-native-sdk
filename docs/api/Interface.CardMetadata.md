# Interface: CardMetadata

What the gateway knows about a card from the start of its number (`POST /cards/bin-lookup`).
For showing the card or picking a flow; a payment never depends on it.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-scheme"></a> `scheme` | `readonly` | [`CardScheme`](TypeAlias.CardScheme.md) | `'VISA'` or `'MASTERCARD'`; the native SDKs never put `'UNKNOWN'` here. |
| <a id="property-corporate"></a> `corporate` | `readonly` | `boolean` | - |
| <a id="property-brand"></a> `brand?` | `readonly` | `string` | The product level of the card, e.g. `GOLD`. |
| <a id="property-servicetype"></a> `serviceType?` | `readonly` | [`CardServiceType`](TypeAlias.CardServiceType.md) | - |
| <a id="property-issuer"></a> `issuer?` | `readonly` | `string` | The name of the bank that issued the card. |
| <a id="property-issuercountry"></a> `issuerCountry?` | `readonly` | `string` | The issuer's country, ISO 3166-1 alpha-3, e.g. `CZE`. |
