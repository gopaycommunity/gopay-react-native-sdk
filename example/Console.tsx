import {
  GopayError,
  GopaySDK,
  type GopayConfig,
  type PaymentSession,
} from '@gopaycz/gopay-react-native-sdk';
import { requireNativeModule } from 'expo';
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { CardFormCheckout, Checkout } from './Checkout';
import { DemoConfig } from './DemoConfig';
import { chargedAmount, type DemoSettings } from './DemoSettings';
import { KeyboardCheckout } from './KeyboardCheckout';
import { createPayment } from './MerchantBackendSimulator';
import { describeError, toJson } from './describe';
import { monospace, usePalette } from './palette';
import { EnvironmentBadge, Header, Screen } from './ui';

// The developer console: a tool for checking the bridge by hand, call by call. The merchant's keys
// come from example/.env.local (see DemoConfig.ts), which git ignores; the repository holds none.
const config: GopayConfig = DemoConfig.sdkConfig;

/**
 * A custom locale under a code the SDK does not have, every string marked so it shows which set the
 * form uses. The plain initialize has none and removes it (see the README).
 */
const CUSTOM_LOCALES: GopayConfig['customLocales'] = {
  xx: {
    panLabel: '[xx] Card',
    panPlaceholder: '[xx] 0000',
    expLabel: '[xx] Expiry',
    expPlaceholder: '[xx] MM/YY',
    cvvLabel: '[xx] Code',
    cvvPlaceholder: '[xx] 000',
    pay: '[xx] Pay',
    panErrorPattern: '[xx] Bad card',
    expErrorPattern: '[xx] Bad expiry',
    cvvErrorPattern: '[xx] Bad code',
    patternErrorMessage: '[xx] Bad format',
    requiredErrorMessage: '[xx] Required',
    screenCaptureNotice: '[xx] Hidden while recording',
  },
};

/** The native module as it is, to show the raw envelope of a call on a session that does not exist. */
const nativeModule = requireNativeModule<{
  sessionGetStatus(paymentId: string): Promise<unknown>;
}>('GopayReactNativeSDK');

/** A thrown value as JSON: a GopayError with every field, anything else with its name and message. */
function errorJson(error: unknown): string {
  if (error instanceof GopayError) {
    const { name, code, message, httpStatus, chargeState, gatewayError } = error;
    return toJson({ name, code, message, httpStatus, chargeState, gatewayError });
  }
  if (error instanceof Error) return toJson({ name: error.name, message: error.message });
  return describeError(error);
}

/**
 * The console, as `ContentView` and `SDKTestActivity` of the native demos: a button for each call
 * and what it answered as JSON, without secrets (`toJson` hides the payment secret and the
 * customer's e-mail and phone). The names of the buttons and fields are what the coordination's test
 * scripts tap: keep them.
 */
export function Console(props: { settings: DemoSettings; onClose: () => void }) {
  const { settings, onClose } = props;
  const palette = usePalette();
  const [paymentId, setPaymentId] = useState('');
  const [paymentSecret, setPaymentSecret] = useState('');
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [output, setOutput] = useState('');
  // The Strict Mode checkout: what it was mounted with, its log and the handle it holds.
  const [checkout, setCheckout] = useState<{ paymentId: string; paymentSecret: string } | null>(
    null
  );
  const [checkoutLog, setCheckoutLog] = useState<string[]>([]);
  const [checkoutHandle, setCheckoutHandle] = useState<PaymentSession | null>(null);
  const logCheckout = useCallback(
    (line: string) => setCheckoutLog((lines) => [...lines, line]),
    []
  );
  // The two handles of `two starts at once`.
  const [pair, setPair] = useState<PaymentSession[]>([]);
  // The checkout screen for the keyboard, focus and accessibility, shown instead of this one.
  const [keyboardCheckout, setKeyboardCheckout] = useState(false);
  // Android's back from that screen returns here, not to the menu: registered after the app's own
  // listener, this one is asked first, and the console with its handles stays mounted.
  useEffect(() => {
    if (!keyboardCheckout) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setKeyboardCheckout(false);
      return true;
    });
    return () => subscription.remove();
  }, [keyboardCheckout]);

  // Leaving the console closes the handles it holds; the native session closes with the last one.
  const held = useRef<PaymentSession[]>([]);
  useEffect(() => {
    held.current = [session, checkoutHandle, ...pair].filter((h): h is PaymentSession => !!h);
  }, [session, checkoutHandle, pair]);
  useEffect(
    () => () => {
      for (const handle of held.current) handle.close().catch(() => {});
    },
    []
  );

  // The output never shows the payment secret: no call returns it, and it is never printed.
  const run = (label: string, call: () => unknown) => async () => {
    setOutput(`${label}…`);
    try {
      const result = await call();
      setOutput(`${label}: OK\n${toJson(result)}`);
    } catch (error) {
      setOutput(
        `${label}: ${error instanceof GopayError ? 'GopayError' : 'error'}\n${errorJson(error)}`
      );
    }
  };

  const withSession = (label: string, call: (session: PaymentSession) => unknown) =>
    run(label, () => {
      if (!session) throw new Error('No session handle yet: start or get a session first.');
      return call(session);
    });

  const buttons: [string, () => Promise<void>][] = [
    ['initialize', run('initialize', () => GopaySDK.initialize(config))],
    [
      'create payment (simulator)',
      // What the merchant's server does; the pair goes into the fields, the secret stays hidden.
      run('create payment (simulator)', async () => {
        const amount = chargedAmount(settings);
        const created = await createPayment(amount, 'CZK');
        setPaymentId(created.paymentId);
        setPaymentSecret(created.paymentSecret);
        return {
          paymentId: created.paymentId,
          amount,
          currency: 'CZK',
          paymentSecret: 'filled in',
        };
      }),
    ],
    [
      'initialize (customLocales xx)',
      run('initialize (customLocales xx)', () =>
        GopaySDK.initialize({ ...config, customLocales: CUSTOM_LOCALES })
      ),
    ],
    [
      'initialize (bad development URL)',
      run('initialize (bad development URL)', () =>
        GopaySDK.initialize({ environment: { development: 'not a url' } })
      ),
    ],
    [
      'startPaymentSession',
      run('startPaymentSession', async () => {
        const started = await GopaySDK.startPaymentSession({ paymentId, paymentSecret });
        setSession(started);
        return { paymentId: started.paymentId };
      }),
    ],
    [
      'getPaymentSession',
      run('getPaymentSession', async () => {
        const found = await GopaySDK.getPaymentSession(paymentId);
        if (found) setSession(found);
        return found && { paymentId: found.paymentId };
      }),
    ],
    [
      'closeAllPaymentSessions',
      run('closeAllPaymentSessions', () => GopaySDK.closeAllPaymentSessions()),
    ],
    ['session.getStatus', withSession('getStatus', (s) => s.getStatus())],
    ['session.getPaymentOutcome', withSession('getPaymentOutcome', (s) => s.getPaymentOutcome())],
    ['session.getChargeState', withSession('getChargeState', (s) => s.getChargeState())],
    ['session.getQrPaymentInfo', withSession('getQrPaymentInfo', (s) => s.getQrPaymentInfo())],
    ['session.close', withSession('close', (s) => s.close())],
    [
      'initialize (other connection)',
      // Another request timeout is another connection: the native SDK closes every session.
      run('initialize (other connection)', () =>
        GopaySDK.initialize({ ...config, requestTimeoutMs: 31_000 })
      ),
    ],
    [
      'mount checkout (Strict Mode)',
      run('mount checkout (Strict Mode)', () => {
        setCheckoutLog([]);
        setCheckout({ paymentId, paymentSecret });
        return { paymentId };
      }),
    ],
    [
      'unmount checkout',
      run('unmount checkout', () => {
        setCheckout(null);
        return null;
      }),
    ],
    [
      'checkout: getStatus',
      run('checkout: getStatus', () => {
        if (!checkoutHandle) throw new Error('The checkout holds no handle.');
        return checkoutHandle.getStatus();
      }),
    ],
    [
      'two starts at once',
      run('two starts at once', async () => {
        const results = await Promise.allSettled([
          GopaySDK.startPaymentSession({ paymentId, paymentSecret }),
          GopaySDK.startPaymentSession({ paymentId, paymentSecret }),
        ]);
        const handles = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
        setPair((kept) => [...kept, ...handles]);
        const described = results.map((r) =>
          r.status === 'fulfilled'
            ? { handle: r.value.paymentId }
            : { error: r.reason instanceof GopayError ? r.reason.code : String(r.reason) }
        );
        let getStatus: unknown = 'no handle';
        if (handles[0]) {
          try {
            getStatus = await handles[0].getStatus();
          } catch (error) {
            getStatus = { error: error instanceof GopayError ? error.code : String(error) };
          }
        }
        return { results: described, getStatus };
      }),
    ],
    [
      'close both',
      run('close both', async () => {
        const closing = pair;
        setPair([]);
        const results = await Promise.allSettled(closing.map((handle) => handle.close()));
        return results.map((r) =>
          r.status === 'fulfilled'
            ? 'closed'
            : { error: r.reason instanceof GopayError ? r.reason.code : String(r.reason) }
        );
      }),
    ],
    [
      'native envelope: getStatus without a session',
      run('raw envelope', () => nativeModule.sessionGetStatus(paymentId || 'no-such-payment')),
    ],
  ];

  // The keyboard checkout replaces the console: its card form unmounts (the card is wiped) and so
  // does a mounted Strict Mode checkout (it closes its handle); closing this screen mounts them again.
  if (keyboardCheckout) {
    return (
      <View style={[styles.safe, { backgroundColor: palette.canvas }]}>
        <KeyboardCheckout config={config} onClose={() => setKeyboardCheckout(false)} />
      </View>
    );
  }

  const input = [styles.input, { borderColor: palette.line, color: palette.ink }];
  const small = [styles.small, { color: palette.inkMuted }];
  const button = [styles.button, { backgroundColor: palette.callButton }];
  const buttonText = [styles.buttonText, { color: palette.onButton }];
  const outputStyle = [styles.output, { color: palette.ink, backgroundColor: palette.surface }];

  return (
    <Screen testID="console">
      <Header title="Developer console" onBack={onClose} />
      <Text style={[styles.label, { color: palette.inkMuted }]}>Native GoPay SDK</Text>
      <Text testID="sdk-version" style={[styles.version, { color: palette.ink }]}>
        {GopaySDK.version}
      </Text>
      <Text style={small}>{GopaySDK.chargeReturnUrl}</Text>
      <EnvironmentBadge />
      <Text style={small}>
        {DemoConfig.environment}, clientId {config.clientId ? 'set' : 'missing'}, shareableKey{' '}
        {config.shareableKey ? 'set' : 'missing'}, simulator{' '}
        {DemoConfig.credentials.clientSecret && DemoConfig.credentials.goid ? 'set' : 'missing'}
      </Text>
      <Pressable
        testID="keyboard checkout"
        style={[button, styles.screenButton]}
        onPress={() => setKeyboardCheckout(true)}>
        <Text style={buttonText}>keyboard checkout</Text>
      </Pressable>

      <TextInput
        testID="payment-id"
        style={input}
        placeholder="paymentId"
        placeholderTextColor={palette.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        value={paymentId}
        onChangeText={setPaymentId}
      />
      <TextInput
        testID="payment-secret"
        style={input}
        placeholder="paymentSecret"
        placeholderTextColor={palette.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        value={paymentSecret}
        onChangeText={setPaymentSecret}
      />
      <Text style={small}>Session handle: {session ? session.paymentId : 'none'}</Text>

      <View style={styles.buttons}>
        {buttons.map(([title, onPress]) => (
          <Pressable key={title} testID={title} style={button} onPress={onPress}>
            <Text style={buttonText}>{title}</Text>
          </Pressable>
        ))}
      </View>

      {checkout && (
        <StrictMode>
          <Checkout
            paymentId={checkout.paymentId}
            paymentSecret={checkout.paymentSecret}
            log={logCheckout}
            onHandle={setCheckoutHandle}
          />
        </StrictMode>
      )}
      {/* In Strict Mode, so that a double effect run of the form would show. */}
      <StrictMode>
        <CardFormCheckout output={setOutput} session={session} />
      </StrictMode>

      <Text style={small}>Two starts: {pair.length} handle(s) kept</Text>
      <Text testID="checkout-log" selectable style={outputStyle}>
        {checkoutLog.length ? checkoutLog.join('\n') : 'checkout log: empty'}
      </Text>

      <Text testID="output" selectable style={outputStyle}>
        {output || 'output: empty'}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  label: { fontSize: 14 },
  version: { fontSize: 28, fontWeight: '600' },
  small: { fontSize: 12 },
  input: { borderWidth: 1, borderRadius: 6, padding: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: { borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  buttonText: { fontSize: 12 },
  screenButton: { alignSelf: 'flex-start' },
  output: { fontFamily: monospace, fontSize: 11, padding: 8, borderRadius: 6 },
});
