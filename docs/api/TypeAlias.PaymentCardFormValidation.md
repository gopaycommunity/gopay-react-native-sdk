# Type Alias: PaymentCardFormValidation

```ts
type PaymentCardFormValidation = "hidden" | "live" | "onSubmit";
```

When the form shows its inline errors, as the native `PaymentCardFormValidationDisplay`:
- `'hidden'` (default): never; the app shows its own.
- `'live'`: a field once the user is done with it, and after a submit every field the user has
  typed into; an empty field is never marked in this mode.
- `'onSubmit'`: every invalid field while `submitAttempted` is `true`.
