# Interface: GopayLocaleStrings

The strings of `PaymentCardForm`, the 12 keys both native SDKs share, all required as they are
there: a partial translation would put a string of another language into the form.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-panlabel"></a> `panLabel` | `readonly` | `string` | - |
| <a id="property-panplaceholder"></a> `panPlaceholder` | `readonly` | `string` | - |
| <a id="property-explabel"></a> `expLabel` | `readonly` | `string` | - |
| <a id="property-expplaceholder"></a> `expPlaceholder` | `readonly` | `string` | - |
| <a id="property-cvvlabel"></a> `cvvLabel` | `readonly` | `string` | - |
| <a id="property-cvvplaceholder"></a> `cvvPlaceholder` | `readonly` | `string` | - |
| <a id="property-pay"></a> `pay` | `readonly` | `string` | The form has no button; the string is there for the app's own. |
| <a id="property-panerrorpattern"></a> `panErrorPattern` | `readonly` | `string` | - |
| <a id="property-experrorpattern"></a> `expErrorPattern` | `readonly` | `string` | - |
| <a id="property-cvverrorpattern"></a> `cvvErrorPattern` | `readonly` | `string` | - |
| <a id="property-patternerrormessage"></a> `patternErrorMessage` | `readonly` | `string` | - |
| <a id="property-requirederrormessage"></a> `requiredErrorMessage` | `readonly` | `string` | - |
| <a id="property-screencapturenotice"></a> `screenCaptureNotice?` | `readonly` | `string` | iOS only: the text over the form while the screen is recorded or mirrored, when the iOS form hides its fields. Left out, the cover shows no text, as in the iOS SDK. Android has no such cover (the window is kept out of captures with `FLAG_SECURE`) and ignores it. |
