import { GopayError } from './GopayError';
import NativeGopay from './GopayReactNativeSDKModule';
import { awaitChargeState } from './callbacks';
import { type Envelope, unwrap } from './envelope';
import type {
  AwaitChargeOptions,
  ChargeOptions,
  ChargePaymentResponse,
  Handle3dsVerificationParams,
  PaymentDetails,
  PaymentOutcome,
  QrCodeFormat,
  QrPaymentDetails,
} from './models';

/**
 * A payment-scoped session, `PaymentSession` of the native SDKs. In JS it is only a handle on the
 * session the native SDK keeps under `paymentId`; several handles may share one session. A call on
 * a closed handle, or on a session the native SDK no longer has, fails with `AUTH_013`.
 */
export interface PaymentSession {
  /** The payment's `id`, as passed to `GopaySDK.startPaymentSession`. */
  readonly paymentId: string;
  /** Reads the payment as the gateway reports it (`GET /payments/{id}`), without its secret. */
  getStatus(): Promise<PaymentDetails>;
  /**
   * Reads the payment once and says how it stands, without waiting: `'PAID'`, `'DECLINED'`,
   * `'UNDECIDED'` (wait for the charge with `awaitChargeState`) or `'NOT_CHARGED'`. Use it where
   * the app needs an answer now: back from the background during a payment, or after a charge
   * call ended with a network error. It is for the screen the user sees; the notification to your
   * backend settles the order. Rejects with `PAYMENT_012` when the payment does not exist.
   */
  getPaymentOutcome(): Promise<PaymentOutcome>;
  /**
   * Charges the payment with the JWE of a card, the one `GopaySDK.submitCardForm` returned. The
   * gateway takes each JWE once. Read the result with {@link PaymentSession.awaitChargeState}.
   */
  chargeWithEncryptedCard(jwe: string, options?: ChargeOptions): Promise<ChargePaymentResponse>;
  /**
   * Charges the payment with a permanent card token your backend got from the gateway. Read the
   * result with {@link PaymentSession.awaitChargeState}.
   */
  chargeWithCardToken(cardToken: string, options?: ChargeOptions): Promise<ChargePaymentResponse>;
  /**
   * Pays with the device's wallet, Apple Pay on iOS and Google Pay on Android, in one call: the
   * native SDK fetches the wallet's configuration for this payment from the gateway, shows the
   * sheet, and charges the token the sheet returns. The token never leaves the native SDK. Read
   * the result with {@link PaymentSession.awaitChargeState}, as after a card charge.
   *
   * Show the wallet button by `GopaySDK.isWalletAvailable()`; a payment the wallet cannot pay
   * then fails here, before a charge exists, and the payment and its session stay usable.
   *
   * Rejects with `PAYMENT_011` when the user closes the sheet without paying (nothing is charged;
   * `getChargeState` then rejects with `PAYMENT_012`), `PAYMENT_004` when the wallet cannot be used
   * (on iOS also when the app's Apple Pay entitlement lacks the Merchant ID the gateway sends),
   * `PAYMENT_003` for a token the SDK cannot use (the iOS Simulator returns an empty one; on
   * Android any other failure of the sheet, and a call with no screen of the app in front) and
   * `PAYMENT_009` while another wallet sheet is open. A charge that fails keeps its own code.
   */
  chargeWithWallet(options?: ChargeOptions): Promise<ChargePaymentResponse>;
  /**
   * Reads the charge once (`GET /payments/{id}/charge`). Rejects with `PAYMENT_012` while the
   * payment has no charge, for example after a wallet sheet closed without paying.
   */
  getChargeState(): Promise<ChargePaymentResponse>;
  /**
   * Polls the charge until it is decided, running a 3DS challenge on the way in `'automatic'`
   * mode, and resolves with the charge once it is `'SUCCEEDED'`. A `'FAILED'` charge rejects with
   * `PAYMENT_006`, one still undecided after `initialTimeoutMs` with `PAYMENT_007`, both with the
   * charge as `chargeState`. A 3DS challenge the user closes rejects with `PAYMENT_011`; a time that
   * is not positive, or a `threeDSMode` that is neither `'automatic'` nor `'manual'`, with
   * `VALIDATION_007` before anything is read. Every callback of `options` has run before the call
   * settles.
   */
  awaitChargeState(options?: AwaitChargeOptions): Promise<ChargePaymentResponse>;
  /**
   * Opens the 3DS challenge at `redirectUrl` in the native SDK's own screen and resolves once the
   * challenge is answered. For `awaitChargeState` in `'manual'` mode, which only reports the address
   * (`onActionRequired`); in `'automatic'` mode the SDK opens it itself. Resolving says that the
   * challenge came back, not that the payment went through: the wait that runs, or `getChargeState`,
   * tells.
   *
   * `redirectUrl` is the `action.redirectUrl` of the charge. One that is not an `http(s)://` address
   * rejects with `PAYMENT_010` before anything opens, and so does a challenge that never reached the
   * user. A challenge the user closes rejects with `PAYMENT_011`; the charge may still be through.
   * One challenge runs at a time in the app: a call while another is open, one that
   * `awaitChargeState` opened in `'automatic'` mode too, rejects with `PAYMENT_008`.
   *
   * On Android the call waits, without a limit, for a screen of the app to be in front before it
   * opens the challenge; closing the session ends that wait with `AUTH_013`.
   */
  handle3dsVerification(params: Handle3dsVerificationParams): Promise<void>;
  /**
   * The details for paying the payment by bank transfer and its QR codes
   * (`GET /payments/{id}/qr-payment/info`), for the customer to scan with a banking app. Charges
   * nothing. `format` is the encoding of the images, `'png'` or `'svg'`; left out, the gateway's
   * default, PNG. Each image in `qrCode` is a base64 string. According to GoPay, requesting it
   * extends the payment's timeout to four days, and it is available only for payments in CZK and
   * EUR.
   */
  getQrPaymentInfo(format?: QrCodeFormat): Promise<QrPaymentDetails>;
  /**
   * Closes this handle for good. The native session, with its secret and token, closes with the
   * last open handle on it, so an effect's cleanup may always call it. Closing it again does nothing.
   */
  close(): Promise<void>;
}

// How JS counts the handles on a native session.
//
// JS keeps no native object, only per payment the handles it gave out on its native session (an
// entry) and the starts and gets that are still asking the native SDK (`pending`). The native
// session is closed when its last handle closes, so that the cleanup of one effect run (React
// Strict Mode runs effects twice) does not close the session another run holds.
//
// A start or get counts as pending from its first, synchronous step until it has its answer.
// While anything is pending for a payment, the close of its last handle is put off until the last
// pending call is done without a handle: a session the native SDK reports to that call is then
// never one JS is closing. A start or get that begins after such a close waits for it before it
// asks. `closeAllPaymentSessions` closes every session regardless; a start or get that overlaps it
// asks the native SDK again once it has run, since an answer from before it may be about a
// session it closed.
//
// After a reload all of this is gone and the native sessions stay; the next start or get finds
// them.

/** The handles on one native session. */
interface Entry {
  /** Open handles. Zero only while their close waits for the pending calls. */
  handles: number;
  /** False once the session is closed or known to be gone; its handles then answer `AUTH_013`. */
  alive: boolean;
}

/** What JS knows about one payment. */
interface Slot {
  /** The entry of its native session, or null when JS gave out no handle on one that is open. */
  entry: Entry | null;
  /** Starts and gets that are still asking the native SDK. */
  pending: number;
  /** Bumped with every handle given out, to tell whether one was given out while a call asked. */
  handedOut: number;
  /** The native close of its session while it runs; never rejects. */
  closing: Promise<void> | null;
}

const slots = new Map<string, Slot>();

/** Bumped by every `closeAllPaymentSessions`. */
let closeAllGeneration = 0;
/** Every native `closeAllPaymentSessions` still running, together; never rejects. */
let closingAll: Promise<void> | null = null;

/** What a handle knows besides its `paymentId`, kept outside the frozen handle. */
const handleState = new WeakMap<PaymentSessionHandle, { entry: Entry; closed: boolean }>();

const ignore = () => {};

function slotOf(paymentId: string): Slot {
  let slot = slots.get(paymentId);
  if (!slot) {
    slot = { entry: null, pending: 0, handedOut: 0, closing: null };
    slots.set(paymentId, slot);
  }
  return slot;
}

/** Drops a slot that holds nothing any more. */
function tidy(paymentId: string, slot: Slot): void {
  if (slot.pending === 0 && !slot.entry && !slot.closing && slots.get(paymentId) === slot) {
    slots.delete(paymentId);
  }
}

/** The error of a call on a closed handle, as the native SDKs throw it for a closed session. */
function sessionClosedError(paymentId: string): GopayError {
  return new GopayError('AUTH_013', `PaymentSession for ${paymentId} is closed`);
}

/** Retires the slot's entry: its handles answer `AUTH_013` from now on. */
function retire(slot: Slot): void {
  if (slot.entry) slot.entry.alive = false;
  slot.entry = null;
}

/** A new handle on the slot's native session, which exists. */
function handOut(paymentId: string, slot: Slot): PaymentSession {
  slot.entry ??= { handles: 0, alive: true };
  slot.entry.handles += 1;
  slot.handedOut += 1;
  const handle = new PaymentSessionHandle(paymentId);
  handleState.set(handle, { entry: slot.entry, closed: false });
  return handle;
}

/**
 * Retires the slot's entry and closes its native session. Resolves with the native answer, which
 * only the handle whose close this is gets to see; a start or get waits on `slot.closing`, which
 * never rejects, so an error of the close is never theirs.
 */
function closeNative(paymentId: string, slot: Slot): Promise<Envelope<null>> {
  retire(slot);
  const close = NativeGopay.sessionClose(paymentId);
  const settled = close.then(ignore, ignore).then(() => {
    if (slot.closing === settled) {
      slot.closing = null;
      tidy(paymentId, slot);
    }
  });
  slot.closing = settled;
  return close;
}

/** Closes the native session when its last handle closed while calls were pending. */
function closeIfPutOff(paymentId: string, slot: Slot): void {
  if (slot.pending === 0 && slot.entry?.handles === 0) {
    // Nobody waits for this close, so its answer goes nowhere.
    closeNative(paymentId, slot).catch(ignore);
  }
}

/** What one round of `obtainSession` answers when `closeAllPaymentSessions` overlapped it. */
const ASK_AGAIN = Symbol('ask again');

/**
 * A handle on the native session of `paymentId`. Asks the native SDK whether it has the session;
 * when it has not, `start` (if given) starts it, and without `start` the answer is null.
 */
export async function obtainSession(
  paymentId: string,
  start?: () => Promise<Envelope<string>>
): Promise<PaymentSession | null> {
  const slot = slotOf(paymentId);
  slot.pending += 1;
  let handle: PaymentSession | null = null;
  try {
    for (;;) {
      const answer = await obtainOnce(paymentId, slot, start);
      if (answer !== ASK_AGAIN) {
        handle = answer;
        return handle;
      }
    }
  } finally {
    slot.pending -= 1;
    if (!handle) closeIfPutOff(paymentId, slot);
    tidy(paymentId, slot);
  }
}

/**
 * One round of `obtainSession`: a handle, null (no session and no `start`), or `ASK_AGAIN` when
 * `closeAllPaymentSessions` began meanwhile and the answer may be about a session it closed.
 */
async function obtainOnce(
  paymentId: string,
  slot: Slot,
  start?: () => Promise<Envelope<string>>
): Promise<PaymentSession | null | typeof ASK_AGAIN> {
  const generation = closeAllGeneration;
  const handedOut = slot.handedOut;
  await closingAll;
  await slot.closing;
  // Neither bridge answers `hasPaymentSession` with an SDK error (iOS looks in its registry,
  // Android checks `isInitialized` first). If it ever did, after a start of this call that
  // `closeAllPaymentSessions` overlapped, the session that start opened would stay open
  // without a handle until `closeAllPaymentSessions` or the next start and close of it.
  const exists = unwrap(await NativeGopay.hasPaymentSession(paymentId));
  // closeAllPaymentSessions began meanwhile: the answer may be about a session it closed.
  if (generation !== closeAllGeneration) return ASK_AGAIN;
  if (!exists) {
    // The session JS had handles on is gone, closed by an `initialize` with another
    // connection for one, unless another call has given out a handle meanwhile.
    if (slot.handedOut === handedOut) retire(slot);
    if (!start) return null;
    const envelope = await start();
    // A start that failed for any reason other than an existing session fails as it is, also
    // when closeAllPaymentSessions overlapped it.
    if (!isAlreadyStarted(envelope)) unwrap(envelope);
    // closeAllPaymentSessions may have closed what this start opened: ask again.
    if (generation !== closeAllGeneration) return ASK_AGAIN;
  }
  return handOut(paymentId, slot);
}

/**
 * Closes every native session and retires every handle given out before. A start or get that runs
 * meanwhile asks the native SDK again once it has run.
 */
export async function closeAllSessions(): Promise<void> {
  closeAllGeneration += 1;
  for (const [paymentId, slot] of slots) {
    retire(slot);
    tidy(paymentId, slot);
  }
  const close = NativeGopay.closeAllPaymentSessions();
  // Chained onto the ones still running: a start that begins after this one has answered must
  // also wait for an earlier one, whose native effect could otherwise close its new session.
  const settled = Promise.all([closingAll, close.then(ignore, ignore)]).then(() => {
    if (closingAll === settled) closingAll = null;
  });
  closingAll = settled;
  unwrap(await close);
}

/** Whether a failed start only says that the payment has a session already. */
function isAlreadyStarted(envelope: Envelope<string>): boolean {
  return 'error' in envelope && envelope.error.code === 'AUTH_012';
}

class PaymentSessionHandle implements PaymentSession {
  constructor(readonly paymentId: string) {
    Object.freeze(this);
  }

  /** The `paymentId` to call native with, or `AUTH_013` for a handle that is closed. */
  private open(): string {
    const state = handleState.get(this);
    if (!state || state.closed || !state.entry.alive) throw sessionClosedError(this.paymentId);
    return this.paymentId;
  }

  async getStatus(): Promise<PaymentDetails> {
    return unwrap(await NativeGopay.sessionGetStatus(this.open()));
  }

  async getPaymentOutcome(): Promise<PaymentOutcome> {
    return unwrap(await NativeGopay.sessionGetPaymentOutcome(this.open()));
  }

  async chargeWithEncryptedCard(
    jwe: string,
    options?: ChargeOptions
  ): Promise<ChargePaymentResponse> {
    return unwrap(
      await NativeGopay.sessionChargeWithEncryptedCard(
        this.open(),
        jwe,
        options?.challengePreference ?? null
      )
    );
  }

  async chargeWithCardToken(
    cardToken: string,
    options?: ChargeOptions
  ): Promise<ChargePaymentResponse> {
    return unwrap(
      await NativeGopay.sessionChargeWithCardToken(
        this.open(),
        cardToken,
        options?.challengePreference ?? null
      )
    );
  }

  async chargeWithWallet(options?: ChargeOptions): Promise<ChargePaymentResponse> {
    return unwrap(
      await NativeGopay.sessionChargeWithWallet(this.open(), options?.challengePreference ?? null)
    );
  }

  async getChargeState(): Promise<ChargePaymentResponse> {
    return unwrap(await NativeGopay.sessionGetChargeState(this.open()));
  }

  async awaitChargeState(options: AwaitChargeOptions = {}): Promise<ChargePaymentResponse> {
    return awaitChargeState(this.open(), options);
  }

  async handle3dsVerification(params: Handle3dsVerificationParams): Promise<void> {
    unwrap(
      await NativeGopay.sessionHandle3dsVerification(
        this.open(),
        params.redirectUrl,
        params.returnUrl ?? null
      )
    );
  }

  async getQrPaymentInfo(format?: QrCodeFormat): Promise<QrPaymentDetails> {
    return unwrap(await NativeGopay.sessionGetQrPaymentInfo(this.open(), format ?? null));
  }

  async close(): Promise<void> {
    const state = handleState.get(this);
    if (!state || state.closed) return;
    state.closed = true;
    const { entry } = state;
    if (!entry.alive) return;
    entry.handles -= 1;
    if (entry.handles > 0) return;
    const slot = slots.get(this.paymentId);
    if (slot?.entry !== entry) return;
    // A start or get is asking the native SDK: the last of them closes the session if it ends
    // without a handle. That put-off close has nobody to report to, so if it fails, it fails
    // silently and the native session stays open.
    if (slot.pending > 0) return;
    unwrap(await closeNative(this.paymentId, slot));
  }
}
