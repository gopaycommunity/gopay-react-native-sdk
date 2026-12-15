# Function: PaymentCardForm()

```ts
function PaymentCardForm(__namedParameters): Element;
```

The card form of the native GoPay SDK, `PaymentCardForm` on iOS (SwiftUI) and Android (Compose),
hosted as it is. What the user types stays native: JS submits the form by its `formId` and
receives only the JWE (`GopaySDK.submitCardForm`).

Unmounting the form drops the card. On Android the form keeps the app's window out of
screenshots (`FLAG_SECURE`) while it is mounted, except in a debuggable build.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `__namedParameters` | `Readonly`\<[`PaymentCardFormProps`](Interface.PaymentCardFormProps.md)\> |

## Returns

`Element`
