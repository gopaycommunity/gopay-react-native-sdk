# Type Alias: GopayErrorCode

```ts
type GopayErrorCode = typeof GOPAY_ERROR_CODES[number];
```

A code of the shared error contract of the native SDKs, such as `'AUTH_010'` or `'PAYMENT_006'`:
`AUTH_009` to `AUTH_013`, `NETWORK_001` to `NETWORK_007` (no `NETWORK_006`), `CONFIG_001`,
`CONFIG_004`, `CONFIG_006`, `PAYMENT_003`, `PAYMENT_004`, `PAYMENT_006` to `PAYMENT_013`,
`VALIDATION_007`, `VALIDATION_008`, `INTERNAL_001` and `INTERNAL_003`. What each one means and
what to do about it is in `ERROR_CODES.md` of the native SDKs.
