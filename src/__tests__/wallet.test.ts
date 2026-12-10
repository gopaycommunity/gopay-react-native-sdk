/** `isWalletAvailable` and `chargeWithWallet`, Apple Pay and Google Pay. */

import { readFileSync } from 'fs';
import { join } from 'path';

const mockNative = {
  version: '3.2.0',
  chargeReturnUrl: 'https://gopay.com/sdk/charge-return',
  hasPaymentSession: jest.fn(),
  closeAllPaymentSessions: jest.fn(),
  sessionClose: jest.fn(),
  isWalletAvailable: jest.fn(),
  sessionChargeWithWallet: jest.fn(),
  sessionGetChargeState: jest.fn(),
  addListener: jest.fn(() => ({ remove: () => {} })),
};

jest.mock('expo', () => ({
  NativeModule: class {},
  requireNativeModule: () => mockNative,
  requireNativeView: () => 'NativePaymentCardForm',
}));

const { GopayError, GopaySDK } = require('../index') as typeof import('../index');
type PaymentSession = import('../index').PaymentSession;
type ChargePaymentResponse = import('../index').ChargePaymentResponse;

const repoRoot = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(repoRoot, path), 'utf8');

const SWIFT_MODULE = 'ios/GopayReactNativeSDKModule.swift';
const KOTLIN_MODULE = 'android/src/main/java/cz/gopay/reactnative/GopayReactNativeSDKModule.kt';

/** A promise native answers with when the test says so. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const charge = (state: ChargePaymentResponse['state'], extra: object = {}) =>
  ({ id: 'charge-1', state, ...extra }) as ChargePaymentResponse;

async function openSession(paymentId = 'p1'): Promise<PaymentSession> {
  mockNative.hasPaymentSession.mockResolvedValueOnce({ result: true });
  return (await GopaySDK.getPaymentSession(paymentId))!;
}

beforeEach(async () => {
  mockNative.closeAllPaymentSessions.mockResolvedValue({ result: null });
  await GopaySDK.closeAllPaymentSessions();
  jest.clearAllMocks();
  mockNative.sessionClose.mockResolvedValue({ result: null });
});

describe('isWalletAvailable', () => {
  it.each([true, false])('resolves with what native answers, %s', async (available) => {
    mockNative.isWalletAvailable.mockResolvedValue(available);

    await expect(GopaySDK.isWalletAvailable()).resolves.toBe(available);
    expect(mockNative.isWalletAvailable).toHaveBeenCalledWith();
  });

  it('needs no initialize and no session', async () => {
    mockNative.isWalletAvailable.mockResolvedValue(false);

    await GopaySDK.isWalletAvailable();

    expect(mockNative.hasPaymentSession).not.toHaveBeenCalled();
  });

  it('passes a failure of the bridge on as a plain error, not a GopayError', async () => {
    mockNative.isWalletAvailable.mockRejectedValue(new Error('the native call failed'));

    const failure = await GopaySDK.isWalletAvailable().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(GopayError);
    expect((failure as Error).message).toBe('the native call failed');
  });
});

describe('chargeWithWallet', () => {
  it('passes no preference without options and resolves with the charge', async () => {
    const requested = charge('REQUESTED');
    mockNative.sessionChargeWithWallet.mockResolvedValue({ result: requested });
    const session = await openSession();

    await expect(session.chargeWithWallet()).resolves.toEqual(requested);

    expect(mockNative.sessionChargeWithWallet).toHaveBeenCalledWith('p1', null);
  });

  it('passes challengePreference as the API value', async () => {
    mockNative.sessionChargeWithWallet.mockResolvedValue({ result: charge('ACTION_REQUIRED') });
    const session = await openSession();

    await session.chargeWithWallet({ challengePreference: 'NO_CHALLENGE_PREFERRED' });
    await session.chargeWithWallet({});

    expect(mockNative.sessionChargeWithWallet.mock.calls).toEqual([
      ['p1', 'NO_CHALLENGE_PREFERRED'],
      ['p1', null],
    ]);
  });

  it.each([
    ['PAYMENT_011', 'the user closed the sheet'],
    ['PAYMENT_004', 'the wallet cannot be used'],
    ['PAYMENT_003', 'no usable token'],
    ['PAYMENT_009', 'another sheet is open'],
  ])('throws %s of native as a GopayError (%s)', async (code, message) => {
    mockNative.sessionChargeWithWallet.mockResolvedValue({ error: { code, message } });
    const session = await openSession();

    const error = await session.chargeWithWallet().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GopayError);
    expect(error).toMatchObject({ code, message });
  });

  it('keeps the error of a failed charge with every field', async () => {
    const declined = charge('FAILED', { failReason: 'DECLINED' });
    const gatewayError = { error: 'charge_exists', message: 'Charge exists' };
    mockNative.sessionChargeWithWallet.mockResolvedValue({
      error: {
        code: 'PAYMENT_013',
        message: 'exists',
        httpStatus: 409,
        chargeState: declined,
        gatewayError,
      },
    });
    const session = await openSession();

    await expect(session.chargeWithWallet()).rejects.toMatchObject({
      code: 'PAYMENT_013',
      httpStatus: 409,
      chargeState: declined,
      gatewayError,
    });
  });

  it('rejects with a plain error, not a GopayError, when the bridge itself fails', async () => {
    const failure = Object.assign(new Error('bridge'), { code: 'ERR_UNEXPECTED' });
    mockNative.sessionChargeWithWallet.mockRejectedValue(failure);
    const session = await openSession();

    const error = await session.chargeWithWallet().catch((e: unknown) => e);

    expect(error).toBe(failure);
    expect(error).not.toBeInstanceOf(GopayError);
  });

  it('answers AUTH_013 on a closed handle without asking native', async () => {
    const session = await openSession();
    await session.close();

    const error = await session
      .chargeWithWallet({ challengePreference: 'AUTO' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GopayError);
    expect(error).toMatchObject({ code: 'AUTH_013' });
    expect(mockNative.sessionChargeWithWallet).not.toHaveBeenCalled();
  });

  it('answers AUTH_013 before it reads the options', async () => {
    const session = await openSession();
    await session.close();
    const options = {
      get challengePreference(): never {
        throw new Error('options read');
      },
    };

    await expect(session.chargeWithWallet(options)).rejects.toMatchObject({ code: 'AUTH_013' });
  });

  it('answers AUTH_013 on a handle of a session another one replaced', async () => {
    const old = await openSession();
    await GopaySDK.closeAllPaymentSessions();
    const current = await openSession();
    mockNative.sessionChargeWithWallet.mockResolvedValue({ result: charge('REQUESTED') });

    await expect(old.chargeWithWallet()).rejects.toMatchObject({ code: 'AUTH_013' });
    expect(mockNative.sessionChargeWithWallet).not.toHaveBeenCalled();

    await current.chargeWithWallet();
    expect(mockNative.sessionChargeWithWallet).toHaveBeenCalledTimes(1);
  });

  it('stays open while another handle on the session closes during the sheet', async () => {
    const first = await openSession();
    const second = await openSession();
    const sheet = deferred<{ result: ChargePaymentResponse }>();
    mockNative.sessionChargeWithWallet.mockReturnValue(sheet.promise);

    const charged = first.chargeWithWallet();
    await second.close();
    sheet.resolve({ result: charge('REQUESTED') });

    await expect(charged).resolves.toEqual(charge('REQUESTED'));
    expect(mockNative.sessionClose).not.toHaveBeenCalled();
  });
});

describe('the native wallet functions', () => {
  /** The source of the function `name` up to the next one, which must be `next`. */
  const body = (path: string, name: string, next: string) => {
    const source = read(path);
    const start = source.indexOf(`AsyncFunction("${name}")`);
    const end = source.indexOf(`AsyncFunction("${next}")`);
    expect(start).toBeGreaterThan(-1);
    // Were the functions reordered, the checks below would read nothing and pass.
    expect(end).toBeGreaterThan(start);
    return source.slice(start, end);
  };

  it('answer isWalletAvailable with the SDK’s Bool on both platforms, outside an envelope', () => {
    expect(body(SWIFT_MODULE, 'isWalletAvailable', 'sessionGetStatus')).toMatch(
      /\(\) async -> Bool in\s+await GopaySDK\.isWalletAvailable\(\)\s+\}/
    );
    expect(body(KOTLIN_MODULE, 'isWalletAvailable', 'sessionGetStatus')).toMatch(
      /Coroutine \{ ->\s+GopaySDK\.isWalletAvailable\(\)\s+\}/
    );
  });

  // The session first, as for the card charges: one the SDK no longer has answers AUTH_013.
  it('look the session up first and return an envelope', () => {
    const swift = body(SWIFT_MODULE, 'sessionChargeWithWallet', 'sessionAwaitChargeState');
    const kotlin = body(KOTLIN_MODULE, 'sessionChargeWithWallet', 'sessionAwaitChargeState');

    expect(swift).toMatch(
      /Envelope\.of \{\s+try await Self\.session\(paymentId\)\.chargeWithWallet\(\s+browserData: nil,\s+challengePreference: bridgedChallengePreference\(challengePreference\)\s+\)\.bridged/
    );
    expect(kotlin).toMatch(
      /envelope \{\s+session\(paymentId\)\s+\.chargeWithWallet\(challengePreference = challengePreferenceOf\(challengePreference\)\)\s+\.bridged\(\)/
    );
  });

  it('let the SDK find the screen: no Activity on Android', () => {
    const kotlin = body(KOTLIN_MODULE, 'sessionChargeWithWallet', 'sessionAwaitChargeState');

    expect(kotlin).not.toMatch(/currentActivity|activity\s*=/);
  });

  it('never log anything', () => {
    for (const path of [SWIFT_MODULE, KOTLIN_MODULE]) {
      const cut =
        body(path, 'isWalletAvailable', 'sessionGetStatus') +
        body(path, 'sessionChargeWithWallet', 'sessionAwaitChargeState');
      expect(cut).not.toMatch(/print|NSLog|Log\.|os_log|println/);
    }
  });
});
