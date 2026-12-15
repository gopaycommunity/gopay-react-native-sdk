# @gopaycz/gopay-react-native-sdk

## Namespaces

- [GopaySDK](Namespace.GopaySDK.md)

## Classes

- [GopayError](Class.GopayError.md)

## Interfaces

- [GopayGatewayError](Interface.GopayGatewayError.md)
- [GopayConfig](Interface.GopayConfig.md)
- [StartPaymentSessionParams](Interface.StartPaymentSessionParams.md)
- [PaymentCardFormProps](Interface.PaymentCardFormProps.md)
- [PaymentCardFormTheme](Interface.PaymentCardFormTheme.md)
- [GopayLocaleStrings](Interface.GopayLocaleStrings.md)
- [PaymentCustomer](Interface.PaymentCustomer.md)
- [InstrumentDetails](Interface.InstrumentDetails.md)
- [PaymentInstrumentData](Interface.PaymentInstrumentData.md)
- [ChargeAction](Interface.ChargeAction.md)
- [ChargePaymentResponse](Interface.ChargePaymentResponse.md)
- [ChargeOptions](Interface.ChargeOptions.md)
- [AwaitChargeOptions](Interface.AwaitChargeOptions.md)
- [Handle3dsVerificationParams](Interface.Handle3dsVerificationParams.md)
- [PaymentDetails](Interface.PaymentDetails.md)
- [PaymentOutcome](Interface.PaymentOutcome.md)
- [QrLocalBankAccount](Interface.QrLocalBankAccount.md)
- [QrInternationalBankAccount](Interface.QrInternationalBankAccount.md)
- [QrRecipientBankAccount](Interface.QrRecipientBankAccount.md)
- [QrRecipientAddress](Interface.QrRecipientAddress.md)
- [QrRecipient](Interface.QrRecipient.md)
- [QrCodeList](Interface.QrCodeList.md)
- [QrPaymentDetails](Interface.QrPaymentDetails.md)
- [CardMetadata](Interface.CardMetadata.md)
- [EncryptedCardPayloadWithMetadata](Interface.EncryptedCardPayloadWithMetadata.md)
- [PaymentSession](Interface.PaymentSession.md)

## Type Aliases

- [GopayErrorCode](TypeAlias.GopayErrorCode.md)
- [GopayEnvironment](TypeAlias.GopayEnvironment.md)
- [HexColor](TypeAlias.HexColor.md)
- [PaymentCardFormValidation](TypeAlias.PaymentCardFormValidation.md)
- [Currency](TypeAlias.Currency.md)
- [PaymentState](TypeAlias.PaymentState.md)
- [ChargeState](TypeAlias.ChargeState.md)
- [CardScheme](TypeAlias.CardScheme.md)
- [ChargeActionType](TypeAlias.ChargeActionType.md)
- [Emv3dsState](TypeAlias.Emv3dsState.md)
- [ChallengePreference](TypeAlias.ChallengePreference.md)
- [ThreeDSMode](TypeAlias.ThreeDSMode.md)
- [PaymentOutcomeValue](TypeAlias.PaymentOutcomeValue.md)
- [QrCodeFormat](TypeAlias.QrCodeFormat.md)
- [CardServiceType](TypeAlias.CardServiceType.md)

## Variables

### PAYMENT\_CARD\_FORM\_THEME\_LIMITS

```ts
const PAYMENT_CARD_FORM_THEME_LIMITS: object;
```

The largest values the theme takes, the same on both platforms (points on iOS, dp and sp on
Android). Far above any real form; they keep a value from untyped JS or a typo from reaching a
layout that cannot hold it (Android measures in 32-bit floats and fails on such sizes).

#### Type Declaration

##### length

```ts
readonly length: 1000 = 1000;
```

Every length: heights, widths, paddings, radius, spacings, 0 to this.

##### fontSize

```ts
readonly fontSize: 200 = 200;
```

Font sizes, above 0 up to this.

##### lineHeight

```ts
readonly lineHeight: 400 = 400;
```

`labelLineHeight`, above 0 up to this.

##### letterSpacing

```ts
readonly letterSpacing: 100 = 100;
```

`labelLetterSpacing`, from minus this to this.

## Functions

- [PaymentCardForm](Function.PaymentCardForm.md)
