# Type Alias: PaymentOutcomeValue

```ts
type PaymentOutcomeValue = "PAID" | "DECLINED" | "NOT_CHARGED" | "UNDECIDED";
```

How a payment stands, `PaymentOutcome.Outcome` of the native SDKs:
- `'PAID'`: paid, authorized or refunded, or still open with a charge that succeeded.
- `'DECLINED'`: the charge failed; paying again needs a new payment.
- `'UNDECIDED'`: still open and its charge not decided yet.
- `'NOT_CHARGED'`: nothing was charged; on a payment that is canceled or timed out the payment
  is over.
