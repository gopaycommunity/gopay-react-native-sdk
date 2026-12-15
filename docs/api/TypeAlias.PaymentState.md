# Type Alias: PaymentState

```ts
type PaymentState = 
  | "CREATED"
  | "PAID"
  | "CANCELED"
  | "PAYMENT_METHOD_CHOSEN"
  | "TIMEOUTED"
  | "AUTHORIZED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED"
  | "UNKNOWN";
```

State of a payment (`Payment Details.state`).
