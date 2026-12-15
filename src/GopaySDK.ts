import type { EventSubscription } from 'expo';

import type { GopayError } from './GopayError';
import NativeGopay, { type NativeConfig, type NativeEvents } from './GopayReactNativeSDKModule';
import { invokeCallback, nextCallbackId } from './callbacks';
import { sanitizeCustomLocales, type GopayLocaleStrings } from './cardForm';
import { toGopayError, unwrap } from './envelope';
import type { EncryptedCardPayloadWithMetadata } from './models';
import { closeAllSessions, obtainSession, type PaymentSession } from './sessions';

export type { PaymentSession };

/** Where the SDK talks to: GoPay's production or sandbox gateway, or a gateway at `development`. */
export type GopayEnvironment = 'production' | 'sandbox' | { development: string };

/** Configuration of the SDK, `GopayConfig` of the native SDKs. */
export interface GopayConfig {
  /** `'sandbox'` while you integrate and test, `'production'` for live payments. */
  environment: GopayEnvironment;
  /**
   * Your client id from GoPay. Safe to ship in the app together with `shareableKey`: the pair
   * reaches only the gateway's public endpoints and cannot charge on its own. Needed to encrypt
   * a card and to charge.
   */
  clientId?: string;
  /** Your shareable key from GoPay, the public pair of `clientId`. Never your client secret. */
  shareableKey?: string;
  /** Debug output of the native SDKs in the device log. Default `false`; keep it off in release builds. */
  debugLoggingEnabled?: boolean;
  /**
   * Language of the card form, e.g. `'cs'` or `'en'`. Left out, the form follows the device
   * language, then Czech. The `locale` prop of a form takes precedence.
   */
  locale?: string;
  /**
   * Your own translations of the card form, by locale code (`'cs'`, `'sk'`, …), each with all 12
   * keys of `GopayLocaleStrings`. They take precedence over the SDK's language of the same code
   * and are selected by `locale` here or on the form. The native SDKs keep only the language part
   * of a code (`'cs-CZ'` is `'cs'`). An entry with a key missing is left out, with a warning in
   * development. A later `initialize` replaces them: an entry its config leaves out is removed. A
   * form on screen may show the old strings until it renders again (a prop changes); mounting it
   * again makes sure.
   */
  customLocales?: Record<string, GopayLocaleStrings>;
  /** How long a request to the gateway waits for an answer, in milliseconds. Default 30000 on both platforms. */
  requestTimeoutMs?: number;
  /**
   * Called with each error the native SDK reports, once per error, for central logging. Not every
   * `GopayError` a call throws reaches it: the native SDKs leave out `PAYMENT_007` (an undecided
   * charge) and `PAYMENT_011` (a closed payment window), and the errors the bridge makes itself
   * never come here: `AUTH_013` of a closed handle or of a session the native SDK no longer has,
   * and `VALIDATION_007` of an unknown `threeDSMode`. It does not replace catching the error: the
   * call throws it all the same. It arrives as an event, so it may come shortly after the call
   * has thrown. An exception it throws is logged with `console.error`. Anything but a function
   * counts as no callback.
   */
  errorCallback?: (error: GopayError) => void;
}

/** The request timeout when the config has none, or none the native SDKs accept. */
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

/** The longest timeout Android takes (`Int.MAX_VALUE` ms); a longer one it replaces with its own default. */
const MAX_REQUEST_TIMEOUT_MS = 2_147_483_647;

/** What `GopaySDK.startPaymentSession` takes: the pair your backend got when it created the payment. */
export interface StartPaymentSessionParams {
  /** The payment's `id` from your backend. */
  paymentId: string;
  /**
   * The payment's `payment_secret` from your backend. Goes to the native SDK only and never comes
   * back to JS. Do not store it, log it or put it in a URL.
   */
  paymentSecret: string;
  /** OAuth scopes; the native default is `'payment:charge payment:read'`. */
  scope?: string;
}

/** The config as the native module takes it. Exported for tests. */
export function toNativeConfig(config: GopayConfig): NativeConfig {
  const { environment } = config;
  const native: NativeConfig = {
    environment: 'sandbox',
    debugLoggingEnabled: config.debugLoggingEnabled ?? false,
    requestTimeoutMs: requestTimeoutMs(config.requestTimeoutMs),
  };
  if (environment === 'production' || environment === 'sandbox') {
    native.environment = environment;
  } else if (
    typeof environment === 'object' &&
    environment !== null &&
    typeof environment.development === 'string'
  ) {
    native.environment = 'development';
    native.baseUrl = environment.development;
  } else {
    throw new TypeError(
      "GopayConfig.environment must be 'production', 'sandbox' or { development: baseUrl }"
    );
  }
  if (config.clientId !== undefined) native.clientId = config.clientId;
  if (config.shareableKey !== undefined) native.shareableKey = config.shareableKey;
  if (config.locale !== undefined) native.locale = config.locale;
  const customLocales = sanitizeCustomLocales(config.customLocales);
  if (customLocales !== undefined) native.customLocales = customLocales;
  return native;
}

/**
 * The `errorCallback`s native may still call, by the id it sends with each error: the one of the
 * last `initialize` that succeeded, and those of later ones that failed. A failed `initialize`
 * leaves the native config as it was, callback included, while the error it fails with goes to
 * its own callback, as in the native SDKs.
 */
const errorCallbacks = new Map<string, (error: GopayError) => void>();
let errorSubscription: EventSubscription | null = null;

const dispatchError: NativeEvents['onGopayError'] = ({ callbackId, error }) => {
  const callback = errorCallbacks.get(callbackId);
  if (callback) invokeCallback('errorCallback', callback, toGopayError(error));
};

/**
 * A whole number of milliseconds both native SDKs take as it is. Anything else gets the default
 * here: the bridge always sends a value.
 */
function requestTimeoutMs(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_REQUEST_TIMEOUT_MS;
  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= MAX_REQUEST_TIMEOUT_MS ? rounded : DEFAULT_REQUEST_TIMEOUT_MS;
}

/**
 * Entry point of the GoPay React Native SDK. Mirrors `GopaySDK` of the native iOS and Android SDKs.
 * Every failure of the SDK is thrown as a {@link GopayError}.
 *
 * @namespace
 * @property version The version of the native GoPay SDK this package links, `GopaySDK.version`
 * on iOS and Android.
 * @property chargeReturnUrl `https://gopay.com/sdk/charge-return`, the address the native SDKs
 * close the 3DS screen on when no usable `returnUrl` is given. A merchant without a website
 * creates the payment with it as `callback.return_url`.
 */
export const GopaySDK = Object.freeze({
  /**
   * Version of the native GoPay SDK this package links (`GopaySDK.version` on iOS and Android).
   */
  get version(): string {
    return NativeGopay.version;
  },

  /**
   * `GopaySDK.chargeReturnUrl` of the native SDKs, `https://gopay.com/sdk/charge-return`: the
   * address the 3DS screen closes on when no usable `returnUrl` is given.
   */
  get chargeReturnUrl(): string {
    return NativeGopay.chargeReturnUrl;
  },

  /**
   * Configures the SDK. Calling it again, as a reload does, is safe: with the same connection the
   * open sessions stay; with another one the native SDK closes them. On Android a development base
   * URL the HTTP client refuses throws `CONFIG_006` here; on iOS the first request fails with it.
   *
   * @group Methods
   * @throws {@link GopayError} `CONFIG_006` on Android, as above.
   */
  initialize(config: GopayConfig): void {
    const native = toNativeConfig(config);
    const { errorCallback } = config;
    let callbackId: string | undefined;
    if (typeof errorCallback === 'function') {
      callbackId = nextCallbackId();
      native.errorCallbackId = callbackId;
      // Before the native call: Android reports a failed initialize while it runs.
      errorCallbacks.set(callbackId, errorCallback);
      errorSubscription ??= NativeGopay.addListener('onGopayError', dispatchError);
    }
    let envelope: ReturnType<typeof NativeGopay.initialize>;
    try {
      envelope = NativeGopay.initialize(native);
      if (!('error' in envelope)) {
        // The native SDK now calls this config's callback, or none.
        for (const id of errorCallbacks.keys()) {
          if (id !== callbackId) errorCallbacks.delete(id);
        }
      }
    } catch (error) {
      // Not an SDK error: the native config is as it was, without this callback.
      if (callbackId) errorCallbacks.delete(callbackId);
      throw error;
    } finally {
      if (errorCallbacks.size === 0) {
        errorSubscription?.remove();
        errorSubscription = null;
      }
    }
    unwrap(envelope);
  },

  /**
   * Starts the session for a payment and resolves once the native SDK has it.
   *
   * Unlike the native SDKs, a start for a payment that has a session already (after a reload, for
   * one) resolves with a handle on that session instead of throwing `AUTH_012`. JS asks the native
   * SDK first, so such a start sends nothing: its `paymentSecret` goes nowhere. The secret reaches
   * the gateway a second time in two cases only: when two starts of the same payment run at once,
   * as the two effect runs of React Strict Mode do, the second one sends its secret before the
   * native SDK answers `AUTH_012`, and then resolves with a handle too, unless the gateway refuses
   * that secret; and when `closeAllPaymentSessions` overlaps a start, which may have closed the
   * session the start opened, the start asks again and starts natively once more with its secret.
   *
   * Each handle is closed on its own; the native session closes with the last one.
   *
   * @group Methods
   * @throws {@link GopayError} `AUTH_010` when the gateway refuses the pair, `CONFIG_001` before
   *   `initialize`, a `NETWORK_*` code when the gateway gives no usable answer.
   */
  async startPaymentSession(params: StartPaymentSessionParams): Promise<PaymentSession> {
    const { paymentId, paymentSecret, scope } = params;
    const session = await obtainSession(paymentId, () =>
      NativeGopay.startPaymentSession(paymentId, paymentSecret, scope ?? null)
    );
    // obtainSession with a start returns a handle or throws.
    return session!;
  },

  /**
   * A new handle on the session of `paymentId`, or `null` when the native SDK has none. The handle
   * counts as one of the session's handles: close it when done. Before `initialize` it answers
   * `null`.
   *
   * @group Methods
   * @throws {@link GopayError} An error the native SDK reports.
   */
  async getPaymentSession(paymentId: string): Promise<PaymentSession | null> {
    return obtainSession(paymentId);
  },

  /**
   * Closes every open session; every handle given out before answers `AUTH_013`. Before
   * `initialize` it does nothing.
   *
   * @group Methods
   * @throws {@link GopayError} An error the native SDK reports.
   */
  async closeAllPaymentSessions(): Promise<void> {
    await closeAllSessions();
  },

  /**
   * Whether the device's wallet can pay: Apple Pay on iOS, Google Pay on Android. Use it to show
   * or hide the wallet button before {@link PaymentSession.chargeWithWallet}. Never rejects with a
   * `GopayError`: where the device cannot tell, the answer is `false`. A failure of the bridge itself
   * rejects as a plain error, like any call.
   *
   * It checks the device only: whether the user has a card saved in the wallet is not checked (the
   * sheet lets them add one), and neither are the card networks of a particular payment. On iOS it
   * needs no `initialize`. On Android it asks Google Play services, in the environment the config
   * implies (`TEST` unless the environment is `'production'`), and answers `false` before
   * `initialize` and where Play services cannot be asked.
   *
   * @group Methods
   */
  async isWalletAvailable(): Promise<boolean> {
    return NativeGopay.isWalletAvailable();
  },

  /**
   * Encrypts the card the `PaymentCardForm` with `formId` holds into a JWE for the merchant's
   * backend. The card itself never reaches JS. On success the native SDK drops its copy of the
   * card and empties the form; a failure leaves the card as the user typed it. One submit runs
   * per form: a second call while it runs encrypts nothing again and gets the same JWE or the same
   * error, and the fields take no edit meanwhile.
   *
   * Use the JWE promptly and for a single charge: the gateway accepts it once and within 10
   * minutes of its creation. Never log it.
   *
   * @group Methods
   * @throws {@link GopayError} `VALIDATION_008` when no form is on screen under `formId` or its fields
   *   are empty, `VALIDATION_007` for an invalid card, `CONFIG_001` before
   *   `initialize`, and otherwise what the encryption ends with.
   */
  async submitCardForm(formId: string): Promise<string> {
    return unwrap(await NativeGopay.submitCardForm(formId));
  },

  /**
   * `submitCardForm` that also returns what the gateway knows about the card (`CardMetadata`), for
   * showing the card or picking a flow; never let a payment depend on it. The lookup never fails
   * the call: when the gateway knows nothing about the card, or gives no answer within 3 seconds,
   * `cardMetadata` is missing and the JWE comes all the same. The call can therefore take up to 3
   * seconds longer; keep the pay button disabled until it returns.
   *
   * @group Methods
   * @throws {@link GopayError} What `submitCardForm` throws, for the same reasons.
   */
  async submitCardFormWithMetadata(formId: string): Promise<EncryptedCardPayloadWithMetadata> {
    return unwrap(await NativeGopay.submitCardFormWithMetadata(formId));
  },

  /**
   * Drops the native SDK's copy of the card in the form with `formId` and empties its fields, for
   * when the user abandons the checkout while the form stays on screen. Never throws, and works
   * before `initialize` too. A form another one under the same `formId` covers is emptied too.
   *
   * @group Methods
   */
  clearCardFormData(formId: string): void {
    NativeGopay.clearCardFormData(formId);
  },
});
