# Type Alias: ChargeState

```ts
type ChargeState = 
  | "REQUESTED"
  | "PROCESSING"
  | "ACTION_REQUIRED"
  | "SUCCEEDED"
  | "FAILED"
  | "UNKNOWN";
```

State of a charge. Decided only once it is `'SUCCEEDED'` or `'FAILED'`; `'ACTION_REQUIRED'`
means a 3DS challenge is waiting.
