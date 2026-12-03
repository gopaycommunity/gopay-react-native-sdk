import { GopayError, type CardMetadata } from '@gopaycz/gopay-react-native-sdk';

// What the example shows of a thrown value, a response, a JWE and a card's metadata, shared by every
// screen. The JWE is never shown, only its length and parts. A response is shown without the
// customer's e-mail and phone number and without any payment secret, as `JSONPreview` and
// `DemoRedaction` of the native demos do: a console gets copied into tickets and screenshots.

/** What stands in for a value the example does not show. */
export const HIDDEN = '(hidden)';

const HIDDEN_KEYS = new Set([
  'payment_secret',
  'paymentSecret',
  'email',
  'phone_number',
  'phoneNumber',
]);

/** A copy of `value` with the values of the hidden keys replaced, at any depth. */
export function redacted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redacted);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        HIDDEN_KEYS.has(key) && entry !== null && entry !== undefined ? HIDDEN : redacted(entry),
      ])
    );
  }
  return value;
}

/** A response as indented JSON, without the hidden keys' values. */
export const toJson = (value: unknown) => JSON.stringify(redacted(value ?? null), null, 2);

/** A thrown value: a GopayError with every field, anything else with its name and message. */
export function describeError(error: unknown): string {
  if (error instanceof GopayError) {
    const { code, message, httpStatus, chargeState, gatewayError } = error;
    return `GopayError ${JSON.stringify(redacted({ code, message, httpStatus, chargeState, gatewayError }))}`;
  }
  return `${(error as Error)?.name ?? 'error'} ${(error as Error)?.message ?? String(error)}`;
}

/** A thrown value in one short line, for a banner: `[CODE] message` or the message. */
export function shortError(error: unknown): string {
  if (error instanceof GopayError) return `[${error.code}] ${error.message}`;
  return (error as Error)?.message ?? String(error);
}

/** A JWE by its length and parts only. */
export const describeJwe = (jwe: string) =>
  `JWE ${jwe.length} characters, ${jwe.split('.').length} parts`;

/** A value no screen shows in full: its first and last characters. */
export function abbreviated(value: string): string {
  return value.length <= 8 ? '…' : `${value.slice(0, 4)}…${value.slice(-2)}`;
}

/**
 * The metadata `submitCardFormWithMetadata` returned, in one line, as `CardMetadataText` of the
 * native demos prints it.
 */
export function cardMetadataLine(metadata: CardMetadata | undefined): string {
  if (!metadata) return 'cardMetadata: no metadata';
  const fields = [
    `scheme=${metadata.scheme}`,
    `corporate=${metadata.corporate}`,
    metadata.brand && `brand=${metadata.brand}`,
    metadata.serviceType && `serviceType=${metadata.serviceType}`,
    metadata.issuer && `issuer=${metadata.issuer}`,
    metadata.issuerCountry && `issuerCountry=${metadata.issuerCountry}`,
  ];
  return `cardMetadata: ${fields.filter(Boolean).join(', ')}`;
}
