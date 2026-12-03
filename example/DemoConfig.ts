import type { GopayConfig, GopayEnvironment } from '@gopaycz/gopay-react-native-sdk';

import { logErrorCallback } from './errorCallback';

// DEMO ONLY. Which gateway the example talks to and the merchant values that go with it, as
// `DemoConfig` of the native demos. They come from `example/.env.local` (see `.env.example` and
// `scripts/env-from-backup.sh`), which git ignores; Expo inlines the `EXPO_PUBLIC_*` values into the
// bundle when it is built. The environment is decided once, by `EXPO_PUBLIC_GOPAY_BASE_URL`, and never
// changes while the app runs: point the example somewhere else with another `.env.local` and a new
// build (in a Release build Gradle and Xcode bundle the JS again only when told to).
//
// The client secret and the GoID are here only for `MerchantBackendSimulator`, because the example
// has no server of its own. An app never holds them: its server creates the payment.

/** The gateways of the native SDKs, `GopayEnvironment.*.baseUrl`, which the RN SDK does not expose. */
const SANDBOX_BASE_URL = 'https://gw.sandbox.gopay.com/gp-gw/api/4.0/';
const PRODUCTION_BASE_URL = 'https://gate.gopay.com/gp-gw/api/4.0/';

export type DemoEnvironment = 'sandbox' | 'production' | 'development';

/** Trims the value and adds the trailing `/` the paths are appended to; empty stays empty. */
export function normalizedBaseUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

const SANDBOX_HOST = 'gw.sandbox.gopay.com';
const PRODUCTION_HOST = 'gate.gopay.com';

/** The host of an `http(s)://` address, in lower case; `null` for anything else. */
export function hostOf(baseUrl: string): string | null {
  const match = /^https?:\/\/([^/?#]+)/i.exec(baseUrl);
  return match ? match[1]!.toLowerCase() : null;
}

/**
 * Which environment a normalized base URL names, by its host whatever the case of its letters:
 * empty is the SDK's own sandbox, the host of one of the SDK's gateways is that environment (also
 * over `http://`, so a production address is never taken for a development one), anything else a
 * gateway of its own (development).
 */
export function environmentFor(baseUrl: string): DemoEnvironment {
  if (baseUrl === '') return 'sandbox';
  const host = hostOf(baseUrl);
  if (host === SANDBOX_HOST) return 'sandbox';
  if (host === PRODUCTION_HOST) return 'production';
  return 'development';
}

// Read one by one: Expo inlines only `process.env.EXPO_PUBLIC_…` written out in full.
const env = {
  baseUrl: process.env.EXPO_PUBLIC_GOPAY_BASE_URL,
  clientId: process.env.EXPO_PUBLIC_GOPAY_CLIENT_ID,
  shareableKey: process.env.EXPO_PUBLIC_GOPAY_SHAREABLE_KEY,
  clientSecret: process.env.EXPO_PUBLIC_GOPAY_CLIENT_SECRET,
  goid: process.env.EXPO_PUBLIC_GOPAY_GOID,
};

const rawBaseUrl = normalizedBaseUrl(env.baseUrl);
const environment = environmentFor(rawBaseUrl);
/** A value that is no `http(s)://` address, which the screens report instead of using it. */
const baseUrlProblem =
  rawBaseUrl && !hostOf(rawBaseUrl)
    ? 'EXPO_PUBLIC_GOPAY_BASE_URL in example/.env.local is not an http(s):// address. Fix it and build again.'
    : null;
/** The SDK's own address for its two gateways, so the simulator and the SDK talk to the same one. */
const baseUrl =
  environment === 'sandbox'
    ? SANDBOX_BASE_URL
    : environment === 'production'
      ? PRODUCTION_BASE_URL
      : rawBaseUrl;

const sdkEnvironment: GopayEnvironment =
  environment === 'development' ? { development: baseUrl } : environment;

/** The merchant values, trimmed; empty when `.env.local` does not have them. */
const credentials = {
  clientId: env.clientId?.trim() ?? '',
  shareableKey: env.shareableKey?.trim() ?? '',
  clientSecret: env.clientSecret?.trim() ?? '',
  goid: env.goid?.trim() ?? '',
};

/** The names of the values `.env.local` lacks, for the screens to say what is missing. */
const missing = [
  ['EXPO_PUBLIC_GOPAY_CLIENT_ID', credentials.clientId],
  ['EXPO_PUBLIC_GOPAY_SHAREABLE_KEY', credentials.shareableKey],
  ['EXPO_PUBLIC_GOPAY_CLIENT_SECRET', credentials.clientSecret],
  ['EXPO_PUBLIC_GOPAY_GOID', credentials.goid],
]
  .filter(([, value]) => !value)
  .map(([name]) => name!);

export const DemoConfig = {
  environment,
  /** The gateway's address, what the simulator sends its requests to. */
  baseUrl,
  /** The gateway's host, for the environment badge. */
  host: hostOf(baseUrl) ?? baseUrl,
  credentials,
  missing,
  /**
   * Why the checkout cannot run, or `null`: no `.env.local` at all, one without some values, or a
   * base URL that is no `http(s)://` address. The console runs without them too, as before, and its
   * calls answer what the SDK answers.
   */
  problem:
    baseUrlProblem ??
    (missing.length
      ? missing.length === 4
        ? 'No merchant configuration: example/.env.local is missing or empty. Copy example/.env.example to example/.env.local, fill in your sandbox test merchant (README, Running the example app) and build again.'
        : `example/.env.local lacks ${missing.join(', ')}. Fill it in and build again.`
      : null),
  /** The SDK config: the merchant's keys, debug logging and the example's `errorCallback`. */
  sdkConfig: {
    environment: sdkEnvironment,
    clientId: credentials.clientId || undefined,
    shareableKey: credentials.shareableKey || undefined,
    debugLoggingEnabled: true,
    errorCallback: logErrorCallback,
  } satisfies GopayConfig as GopayConfig,
};
