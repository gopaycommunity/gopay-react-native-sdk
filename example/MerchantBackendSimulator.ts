import { GopaySDK } from '@gopaycz/gopay-react-native-sdk';

import { DemoConfig } from './DemoConfig';

// DEMO ONLY.
//
// In a real app these calls happen on YOUR server, authenticated with the merchant's
// `client_credentials`; the app never sees the client secret. The app receives only the resulting
// `paymentId` and `paymentSecret`, which it hands to `GopaySDK.startPaymentSession`, and the
// `return_url` the payment was created with, which it hands to `awaitChargeState` and
// `handle3dsVerification`. This file fakes that server so the example is self-contained, as
// `MerchantBackendSimulator` of the native demos does. The API is GoPay Payments 4.0
// (https://api-docs.gopay.com/spec/en/payments.yaml).
//
// Nothing here logs a token, a secret or a response body that carries one.

/** What a merchant backend gives the app: the session pair and the payment's return URL. */
export interface CreatedPayment {
  paymentId: string;
  /** Goes to `startPaymentSession` only; never shown or logged. */
  paymentSecret: string;
  returnUrl: string;
}

/**
 * The `callback.return_url` of every payment of the example. A real backend puts its own address
 * here; the SDK's constant is also what the 3DS screen waits for without one. The gateway takes only
 * an absolute http(s) address.
 */
const RETURN_URL = GopaySDK.chargeReturnUrl;

/** Authenticates as the merchant and creates a payment, returning the pair the SDK needs. */
export async function createPayment(amount: number, currency: string): Promise<CreatedPayment> {
  const token = await merchantToken();
  const json = await send(
    `eshops/${encodeURIComponent(DemoConfig.credentials.goid)}/payments`,
    {
      method: 'POST',
      headers: { ...jsonHeaders, Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        amount,
        currency,
        order_number: `demo-${Date.now()}`,
        order_description: 'GoPay SDK demo payment',
        customer: { email: 'demo@example.com' },
        callback: {
          notification_url: 'https://example.com/gopay/notify',
          return_url: RETURN_URL,
        },
      }),
    },
    'create payment'
  );
  const paymentId = json.id === undefined || json.id === null ? '' : String(json.id);
  const paymentSecret = typeof json.payment_secret === 'string' ? json.payment_secret : '';
  if (!paymentId || !paymentSecret) {
    throw new Error('Failed to create payment: no id or payment_secret in the response');
  }
  return { paymentId, paymentSecret, returnUrl: RETURN_URL };
}

/**
 * Tokenizes a JWE of a card with `POST /cards/tokens` (needs `card:write`) and returns the card
 * token. In production the app sends the JWE to YOUR server, and the server does this.
 */
export async function tokenizeCard(jwe: string): Promise<string> {
  const token = await merchantToken();
  const json = await send(
    'cards/tokens',
    {
      method: 'POST',
      headers: { ...jsonHeaders, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ payload: jwe }),
    },
    'tokenize card'
  );
  if (typeof json.token !== 'string') throw new Error('Failed to tokenize card: no token');
  return json.token;
}

const jsonHeaders = { 'Content-Type': 'application/json', Accept: 'application/json' };

/** The merchant's access token, from the `client_credentials` grant. */
async function merchantToken(): Promise<string> {
  const { clientId, clientSecret } = DemoConfig.credentials;
  if (!clientId || !clientSecret) {
    throw new Error(DemoConfig.problem ?? 'No client id or client secret in example/.env.local');
  }
  const json = await send(
    'oauth2/token',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      },
      body: 'grant_type=client_credentials&scope=payment:write%20payment:read%20card:write%20card:read',
    },
    'acquire merchant token'
  );
  if (typeof json.access_token !== 'string') {
    throw new Error('Failed to acquire merchant token: no access_token');
  }
  return json.access_token;
}

/**
 * Sends a request to the gateway of `DemoConfig` and returns its JSON. A failure says the HTTP status
 * and the gateway's error codes, never the body as it is: that could carry a secret.
 */
async function send(
  path: string,
  init: RequestInit,
  action: string
): Promise<Record<string, unknown>> {
  const response = await fetch(DemoConfig.baseUrl + path, init);
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON; the status says enough.
  }
  if (!response.ok) {
    throw new Error(`Failed to ${action}: HTTP ${response.status}${gatewayErrors(json)}`);
  }
  if (!json || typeof json !== 'object') throw new Error(`Failed to ${action}: no JSON answer`);
  return json as Record<string, unknown>;
}

/**
 * Why the gateway refused, as ` (code error: message, detail)`, or nothing. API 4.0 answers an error
 * with one flat object, `{ code, error, message, detail }` (`Error-Response-Body` of the spec, read the
 * same way by the native `GopayGatewayError.parse`). Only these fields are read; the body as a whole
 * is never shown, and a body of any other shape, `null` included, gives nothing.
 */
function gatewayErrors(json: unknown): string {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return '';
  const body = json as Record<string, unknown>;
  const text = (value: unknown) =>
    typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  const head = [text(body.code), text(body.error)].filter(Boolean).join(' ');
  const tail = [text(body.message), text(body.detail)].filter(Boolean).join(', ');
  const reason = [head, tail].filter(Boolean).join(': ');
  return reason ? ` (${reason})` : '';
}
