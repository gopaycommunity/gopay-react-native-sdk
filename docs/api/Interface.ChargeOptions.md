# Interface: ChargeOptions

Options of a card charge. The browser data for 3DS is the device's; the native SDK fills it in.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-challengepreference"></a> `challengePreference?` | `readonly` | [`ChallengePreference`](TypeAlias.ChallengePreference.md) | Forwarded to the gateway as it is. Without it the charge sends none. |
