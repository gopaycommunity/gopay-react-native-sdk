/** `handle3dsVerification`, the 3DS challenge of the manual path. */

import { readFileSync } from 'fs';
import { join } from 'path';

type Listener = (event: never) => void;
const mockListeners = new Map<string, Set<Listener>>();

const mockNative = {
  version: '3.2.0',
  chargeReturnUrl: 'https://gopay.com/sdk/charge-return',
  initialize: jest.fn(),
  hasPaymentSession: jest.fn(),
  closeAllPaymentSessions: jest.fn(),
  sessionClose: jest.fn(),
  sessionAwaitChargeState: jest.fn(),
  sessionHandle3dsVerification: jest.fn(),
  addListener: jest.fn((name: string, listener: Listener) => {
    const set = mockListeners.get(name) ?? new Set();
    set.add(listener);
    mockListeners.set(name, set);
    return { remove: () => set.delete(listener) };
  }),
};

jest.mock('expo', () => ({
  NativeModule: class {},
  requireNativeModule: () => mockNative,
  requireNativeView: () => 'NativePaymentCardForm',
}));

const { GopayError, GopaySDK } = require('../index') as typeof import('../index');
type PaymentSession = import('../index').PaymentSession;

/** Sends a module event to the listeners JS has now, as native does. */
function emit(name: string, event: object): void {
  for (const listener of [...(mockListeners.get(name) ?? [])])
    (listener as (e: object) => void)(event);
}

const repoRoot = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(repoRoot, path), 'utf8');

const SWIFT_MODULE = 'ios/GopayReactNativeSDKModule.swift';
const KOTLIN_MODULE = 'android/src/main/java/cz/gopay/reactnative/GopayReactNativeSDKModule.kt';

/** Lets every pending promise callback run. */
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A promise native answers with when the test says so. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const REDIRECT_URL = 'https://acs.example/challenge?id=1';
const RETURN_URL = 'https://shop.example/return';

async function openSession(paymentId = 'p1'): Promise<PaymentSession> {
  mockNative.hasPaymentSession.mockResolvedValueOnce({ result: true });
  return (await GopaySDK.getPaymentSession(paymentId))!;
}

beforeEach(async () => {
  mockNative.closeAllPaymentSessions.mockResolvedValue({ result: null });
  await GopaySDK.closeAllPaymentSessions();
  jest.clearAllMocks();
  mockNative.sessionClose.mockResolvedValue({ result: null });
  mockNative.sessionHandle3dsVerification.mockResolvedValue({ result: null });
});

describe('handle3dsVerification', () => {
  it('passes both addresses as they are and resolves with nothing', async () => {
    const session = await openSession();

    const answer = await session.handle3dsVerification({
      redirectUrl: REDIRECT_URL,
      returnUrl: RETURN_URL,
    });

    expect(answer).toBeUndefined();
    expect(mockNative.sessionHandle3dsVerification.mock.calls).toEqual([
      ['p1', REDIRECT_URL, RETURN_URL],
    ]);
  });

  it.each([[{ redirectUrl: REDIRECT_URL }], [{ redirectUrl: REDIRECT_URL, returnUrl: undefined }]])(
    'passes null for a returnUrl left out (%j)',
    async (params) => {
      const session = await openSession();

      await session.handle3dsVerification(params);

      expect(mockNative.sessionHandle3dsVerification.mock.calls).toEqual([
        ['p1', REDIRECT_URL, null],
      ]);
    }
  );

  it('leaves both addresses to native: one that is no address goes on unchanged', async () => {
    mockNative.sessionHandle3dsVerification.mockResolvedValue({
      error: { code: 'PAYMENT_010', message: 'not a web address' },
    });
    const session = await openSession();

    const error = await session
      .handle3dsVerification({ redirectUrl: 'not an address', returnUrl: 'nor this' })
      .catch((e: unknown) => e);

    expect(mockNative.sessionHandle3dsVerification.mock.calls).toEqual([
      ['p1', 'not an address', 'nor this'],
    ]);
    expect(error).toBeInstanceOf(GopayError);
    expect(error).toMatchObject({ code: 'PAYMENT_010', message: 'not a web address' });
  });

  it.each(['PAYMENT_008', 'PAYMENT_010', 'PAYMENT_011', 'AUTH_013'] as const)(
    'throws the %s native answers as a GopayError',
    async (code) => {
      mockNative.sessionHandle3dsVerification.mockResolvedValue({
        error: { code, message: 'native says', httpStatus: 404 },
      });
      const session = await openSession();

      const error = await session
        .handle3dsVerification({ redirectUrl: REDIRECT_URL })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(GopayError);
      expect(error).toMatchObject({ code, message: 'native says', httpStatus: 404 });
    }
  );

  it('rejects with a plain error, not a GopayError, when the bridge itself fails', async () => {
    const failure = Object.assign(new Error('bridge'), { code: 'ERR_UNEXPECTED' });
    mockNative.sessionHandle3dsVerification.mockRejectedValue(failure);
    const session = await openSession();

    const error = await session
      .handle3dsVerification({ redirectUrl: REDIRECT_URL })
      .catch((e: unknown) => e);

    expect(error).toBe(failure);
    expect(error).not.toBeInstanceOf(GopayError);
  });

  it('answers AUTH_013 on a closed handle without asking native', async () => {
    const session = await openSession();
    await session.close();

    const error = await session
      .handle3dsVerification({ redirectUrl: REDIRECT_URL })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GopayError);
    expect(error).toMatchObject({ code: 'AUTH_013' });
    expect(mockNative.sessionHandle3dsVerification).not.toHaveBeenCalled();
  });

  it('answers AUTH_013 on a handle of a session another one replaced', async () => {
    const old = await openSession();
    await GopaySDK.closeAllPaymentSessions();
    const current = await openSession();

    await expect(old.handle3dsVerification({ redirectUrl: REDIRECT_URL })).rejects.toMatchObject({
      code: 'AUTH_013',
    });
    expect(mockNative.sessionHandle3dsVerification).not.toHaveBeenCalled();

    await current.handle3dsVerification({ redirectUrl: REDIRECT_URL });
    expect(mockNative.sessionHandle3dsVerification).toHaveBeenCalledTimes(1);
  });

  it('stays open while another handle on the session closes', async () => {
    const first = await openSession();
    const second = await openSession();
    const challenge = deferred<{ result: null }>();
    mockNative.sessionHandle3dsVerification.mockReturnValue(challenge.promise);

    const verification = first.handle3dsVerification({ redirectUrl: REDIRECT_URL });
    await second.close();
    challenge.resolve({ result: null });

    await expect(verification).resolves.toBeUndefined();
    expect(mockNative.sessionClose).not.toHaveBeenCalled();
  });

  it('runs from onActionRequired while the manual awaitChargeState waits', async () => {
    const wait = deferred<{ result: object; events: number }>();
    const challenge = deferred<{ result: null }>();
    mockNative.sessionAwaitChargeState.mockReturnValue(wait.promise);
    mockNative.sessionHandle3dsVerification.mockReturnValue(challenge.promise);
    const session = await openSession();
    const order: string[] = [];

    const awaited = session
      .awaitChargeState({
        threeDSMode: 'manual',
        onActionRequired: (redirectUrl) => {
          order.push('action required');
          session
            .handle3dsVerification({ redirectUrl, returnUrl: RETURN_URL })
            .then(() => order.push('challenge answered'));
        },
      })
      .then(() => order.push('charge decided'));
    await flush();
    const callId = mockNative.sessionAwaitChargeState.mock.calls[0][1] as string;
    emit('onChargeActionRequired', { callId, redirectUrl: REDIRECT_URL });
    await flush();

    expect(mockNative.sessionHandle3dsVerification.mock.calls).toEqual([
      ['p1', REDIRECT_URL, RETURN_URL],
    ]);
    expect(order).toEqual(['action required']);

    challenge.resolve({ result: null });
    await flush();
    wait.resolve({ result: { id: 'charge-1', state: 'SUCCEEDED' }, events: 1 });
    await awaited;

    expect(order).toEqual(['action required', 'challenge answered', 'charge decided']);
  });
});

describe('the native handle3dsVerification', () => {
  const body = (path: string) => {
    const source = read(path);
    const start = source.indexOf('AsyncFunction("sessionHandle3dsVerification")');
    const end = source.indexOf('AsyncFunction("sessionClose")');
    expect(start).toBeGreaterThan(-1);
    // The function is cut out up to the next one; were they reordered, the checks below would
    // read nothing and pass.
    expect(end).toBeGreaterThan(start);
    const cut = source.slice(start, end);
    expect(cut).toContain('handle3dsVerification(');
    return cut;
  };

  // The native call runs on a closed session too; the bridge has only the sessions the SDK keeps,
  // so both answer AUTH_013 for one that is gone, before either address is judged.
  it('looks the session up on both platforms, and returns an envelope', () => {
    expect(body(SWIFT_MODULE)).toMatch(
      /Envelope\.of \{\s+try await Self\.session\(paymentId\)\.handle3dsVerification\(/
    );
    expect(body(KOTLIN_MODULE)).toMatch(
      /envelope \{\s+session\(paymentId\)\.handle3dsVerification\(redirectUrl, returnUrl\)\s+null/
    );
  });

  it('lets the SDK find the screen: no view controller on iOS, no Activity on Android', () => {
    expect(body(SWIFT_MODULE)).toContain('presenting: nil');
    expect(body(KOTLIN_MODULE)).not.toMatch(/currentActivity|activity\s*=/);
  });

  // Android refuses a redirectUrl by its start, iOS by the scheme of a URL. The iOS bridge hands
  // the SDK a URL it refuses for what only Android would refuse, and never throws a code itself.
  it('on iOS judges the redirectUrl by the rule of the Android SDK, and throws nothing itself', () => {
    // The helper lives beside the other conversions, in the file the iOS tests compile.
    const source = read('ios/Bridged.swift');
    const start = source.indexOf('func challengeUrl(');
    const helper = source.slice(start, source.indexOf('\n}\n', start));

    expect(start).toBeGreaterThan(-1);
    expect(body(SWIFT_MODULE)).toContain('redirectUrl: challengeUrl(redirectUrl)');
    // Each branch whole, in its order: no URL, the start Android accepts, then the scheme only iOS
    // would accept. A condition turned round fails here.
    expect(helper).toMatch(
      /guard let url = URL\(string: redirectUrl\) else \{ return unloadableChallengeUrl \}\s+let lowercased = redirectUrl\.lowercased\(\)\s+if lowercased\.hasPrefix\("http:\/\/"\) \|\| lowercased\.hasPrefix\("https:\/\/"\) \{ return url \}/
    );
    expect(helper).toMatch(
      /return scheme == "http" \|\| scheme == "https" \? unloadableChallengeUrl : url\s*$/
    );
    expect(helper).not.toContain('throw');
    expect(source).toMatch(/let unloadableChallengeUrl = URL\(string: "[A-Za-z]+"\)!/);
  });
});
