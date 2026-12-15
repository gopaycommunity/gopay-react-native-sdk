# Type Alias: Emv3dsState

```ts
type Emv3dsState = 
  | "CREATED"
  | "CHALLENGE_REQUIRED"
  | "AUTHENTICATED_CHALLENGE"
  | "AUTHENTICATED_FRICTIONLESS"
  | "NOT_AUTHENTICATED"
  | "FAILED"
  | "UNKNOWN";
```

State of the 3DS authentication of a charge.
