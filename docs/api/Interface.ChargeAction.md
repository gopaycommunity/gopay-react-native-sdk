# Interface: ChargeAction

What a charge in `'ACTION_REQUIRED'` asks for.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-actiontype"></a> `actionType` | `readonly` | [`ChargeActionType`](TypeAlias.ChargeActionType.md) | - |
| <a id="property-state"></a> `state?` | `readonly` | [`Emv3dsState`](TypeAlias.Emv3dsState.md) | - |
| <a id="property-redirecturl"></a> `redirectUrl?` | `readonly` | `string` | The address of the 3DS challenge, for `PaymentSession.handle3dsVerification`. |
