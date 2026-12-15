# Interface: GopayConfig

Configuration of the SDK, `GopayConfig` of the native SDKs.

## Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-environment"></a> `environment` | [`GopayEnvironment`](TypeAlias.GopayEnvironment.md) | `'sandbox'` while you integrate and test, `'production'` for live payments. |
| <a id="property-clientid"></a> `clientId?` | `string` | Your client id from GoPay. Safe to ship in the app together with `shareableKey`: the pair reaches only the gateway's public endpoints and cannot charge on its own. Needed to encrypt a card and to charge. |
| <a id="property-shareablekey"></a> `shareableKey?` | `string` | Your shareable key from GoPay, the public pair of `clientId`. Never your client secret. |
| <a id="property-debugloggingenabled"></a> `debugLoggingEnabled?` | `boolean` | Debug output of the native SDKs in the device log. Default `false`; keep it off in release builds. |
| <a id="property-locale"></a> `locale?` | `string` | Language of the card form, e.g. `'cs'` or `'en'`. Left out, the form follows the device language, then Czech. The `locale` prop of a form takes precedence. |
| <a id="property-customlocales"></a> `customLocales?` | `Record`\<`string`, [`GopayLocaleStrings`](Interface.GopayLocaleStrings.md)\> | Your own translations of the card form, by locale code (`'cs'`, `'sk'`, …), each with all 12 keys of `GopayLocaleStrings`. They take precedence over the SDK's language of the same code and are selected by `locale` here or on the form. The native SDKs keep only the language part of a code (`'cs-CZ'` is `'cs'`). An entry with a key missing is left out, with a warning in development. A later `initialize` replaces them: an entry its config leaves out is removed. A form on screen may show the old strings until it renders again (a prop changes); mounting it again makes sure. |
| <a id="property-requesttimeoutms"></a> `requestTimeoutMs?` | `number` | How long a request to the gateway waits for an answer, in milliseconds. Default 30000 on both platforms. |
| <a id="property-errorcallback"></a> `errorCallback?` | (`error`) => `void` | Called with each error the native SDK reports, once per error, for central logging. Not every `GopayError` a call throws reaches it: the native SDKs leave out `PAYMENT_007` (an undecided charge) and `PAYMENT_011` (a closed payment window), and the errors the bridge makes itself never come here: `AUTH_013` of a closed handle or of a session the native SDK no longer has, and `VALIDATION_007` of an unknown `threeDSMode`. It does not replace catching the error: the call throws it all the same. It arrives as an event, so it may come shortly after the call has thrown. An exception it throws is logged with `console.error`. Anything but a function counts as no callback. |
