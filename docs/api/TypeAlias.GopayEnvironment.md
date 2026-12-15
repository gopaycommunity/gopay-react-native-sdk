# Type Alias: GopayEnvironment

```ts
type GopayEnvironment = 
  | "production"
  | "sandbox"
  | {
  development: string;
};
```

Where the SDK talks to: GoPay's production or sandbox gateway, or a gateway at `development`.
