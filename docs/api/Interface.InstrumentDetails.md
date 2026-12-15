# Interface: InstrumentDetails

What the gateway reports about the card a charge used; never the whole card number.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-inputtype"></a> `inputType` | `readonly` | `string` | - |
| <a id="property-maskedpan"></a> `maskedPan?` | `readonly` | `string` | The card number with all but a few digits masked. |
| <a id="property-expirationmonth"></a> `expirationMonth?` | `readonly` | `string` | - |
| <a id="property-expirationyear"></a> `expirationYear?` | `readonly` | `string` | - |
| <a id="property-scheme"></a> `scheme?` | `readonly` | [`CardScheme`](TypeAlias.CardScheme.md) | - |
| <a id="property-fingerprint"></a> `fingerprint?` | `readonly` | `string` | - |
