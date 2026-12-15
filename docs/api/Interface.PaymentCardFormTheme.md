# Interface: PaymentCardFormTheme

Appearance of `PaymentCardForm`, the 28 keys the native themes of iOS and Android share, named as
they are there (and after the GoPay web card form). Every key is optional; one left out keeps the
native default. Lengths are numbers in points on iOS and dp on Android; font sizes, line height
and letter spacing are points on iOS and sp on Android. Font weights are CSS numbers, 100 to 900.

A key with a value the form cannot use (a color that is not hex, a length outside 0 to 1000, a
weight outside 100 to 900, a key the two native themes do not share) is left out with a warning
in development. The limits are in `PAYMENT_CARD_FORM_THEME_LIMITS`.

## Properties

| Property | Modifier | Type | Description |
| ------ | ------ | ------ | ------ |
| <a id="property-fontfamily"></a> `fontFamily?` | `readonly` | `string` | Name of a font the app has, applied to every text in the form. A name the platform does not find falls back to the system font. iOS takes the name of a registered family, in any letter case, or the PostScript or full name of one of its faces, which picks only the family: the weights pick the face. Android looks it up as React Native's `fontFamily` does (a font loaded with `expo-font`, one in `assets/fonts`, or a system family). |
| <a id="property-labelcolor"></a> `labelColor?` | `readonly` | `string` | - |
| <a id="property-labelfontsize"></a> `labelFontSize?` | `readonly` | `number` | - |
| <a id="property-labelfontweight"></a> `labelFontWeight?` | `readonly` | `number` | CSS weight, 100 to 900. |
| <a id="property-labellineheight"></a> `labelLineHeight?` | `readonly` | `number` | - |
| <a id="property-labeluppercase"></a> `labelUppercase?` | `readonly` | `boolean` | - |
| <a id="property-labelletterspacing"></a> `labelLetterSpacing?` | `readonly` | `number` | -100 to 100; negative for tighter letters. |
| <a id="property-labelhidden"></a> `labelHidden?` | `readonly` | `boolean` | Hides the labels; they still name their field for screen readers. |
| <a id="property-inputtextcolor"></a> `inputTextColor?` | `readonly` | `string` | - |
| <a id="property-inputfontsize"></a> `inputFontSize?` | `readonly` | `number` | - |
| <a id="property-inputfontweight"></a> `inputFontWeight?` | `readonly` | `number` | CSS weight, 100 to 900. |
| <a id="property-inputheight"></a> `inputHeight?` | `readonly` | `number` | Smallest height of an input, its vertical padding included. 0 means none. |
| <a id="property-placeholdercolor"></a> `placeholderColor?` | `readonly` | `string` | - |
| <a id="property-inputbordercolor"></a> `inputBorderColor?` | `readonly` | `string` | - |
| <a id="property-inputborderwidth"></a> `inputBorderWidth?` | `readonly` | `number` | - |
| <a id="property-inputbackgroundcolor"></a> `inputBackgroundColor?` | `readonly` | `string` | - |
| <a id="property-inputpaddingvertical"></a> `inputPaddingVertical?` | `readonly` | `number` | - |
| <a id="property-inputpaddinghorizontal"></a> `inputPaddingHorizontal?` | `readonly` | `number` | - |
| <a id="property-inputborderradius"></a> `inputBorderRadius?` | `readonly` | `number` | - |
| <a id="property-inputerrorbordercolor"></a> `inputErrorBorderColor?` | `readonly` | `string` | - |
| <a id="property-errortextcolor"></a> `errorTextColor?` | `readonly` | `string` | - |
| <a id="property-errorfontsize"></a> `errorFontSize?` | `readonly` | `number` | - |
| <a id="property-errorminheight"></a> `errorMinHeight?` | `readonly` | `number` | Space reserved for the error line, so the form does not grow when a message shows. |
| <a id="property-errorspacing"></a> `errorSpacing?` | `readonly` | `number` | Distance from an input to its error line; `fieldSpacing` when left out. |
| <a id="property-groupspacing"></a> `groupSpacing?` | `readonly` | `number` | - |
| <a id="property-fieldspacing"></a> `fieldSpacing?` | `readonly` | `number` | - |
| <a id="property-formpadding"></a> `formPadding?` | `readonly` | `number` | - |
| <a id="property-formbackgroundcolor"></a> `formBackgroundColor?` | `readonly` | `string` | - |
