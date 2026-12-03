import {
  GopayError,
  GopaySDK,
  PaymentCardForm,
  type ChargePaymentResponse,
  type ChargeState,
  type PaymentSession,
  type QrPaymentDetails,
} from '@gopaycz/gopay-react-native-sdk';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { DemoConfig } from './DemoConfig';
import { chargedAmount, formatCzk, type DemoSettings } from './DemoSettings';
import { createPayment } from './MerchantBackendSimulator';
import { shortError, toJson } from './describe';
import { monospace, usePalette } from './palette';
import { Banner, EnvironmentBadge, Header, Screen, Surface } from './ui';

// The demo checkout: the file to read to see, in one place, how an app puts the SDK together, as
// `CheckoutViewModel` and `CheckoutController` of the native demos do.
//
//   when the checkout opens:  initialize -> create the payment (your server) -> startPaymentSession
//   when the shopper pays:    submitCardForm / chargeWith…(…) -> awaitChargeState -> the result
//
// The payment and its session exist from the moment the checkout opens, as on the web, so the
// pay button never creates a payment: every method charges the checkout's session. The device is
// asked whether it has a wallet once when the checkout opens, right after `initialize` (Android
// answers false before it), and the wallet's row is shown only when it has; the wallet's
// configuration for the payment is fetched only when the shopper pays with it (`chargeWithWallet`
// does it), as the native demos do.
//
// One attempt at a time: a tap on Pay or Refresh starts an attempt only when none runs (a ref, so
// a quick second tap is refused before React renders), and the late callbacks of an attempt that
// ended change nothing.
//
// A payment is single-use: once its charge failed, paying again needs a new one. After a decline
// the checkout closes the session and opens a new payment at once, behind the result screen. An
// error from before a charge existed keeps the payment and its session.

/** The card form's id, the same for the component and `submitCardForm`. */
const FORM_ID = 'demo-checkout';

type Method = 'card' | 'wallet' | 'bankTransfer';

const WALLET = Platform.OS === 'ios' ? 'Apple Pay' : 'Google Pay';

interface Outcome {
  state: ChargeState;
  charge?: ChargePaymentResponse;
  /** Why the charge failed, or what kept the checkout from learning its result. */
  message?: string;
  /** The payment the result belongs to; after a decline the checkout already holds the next one. */
  paymentId: string;
  /** The charge went out and reading its state failed: not the same as an undecided charge. */
  unread?: boolean;
}

/**
 * Whether a charge call that threw this may still have left a charge on the payment: the gateway
 * has one already (`PAYMENT_013`), it answered with a 5xx, or no answer arrived at all.
 */
function chargeMayExist(error: unknown): boolean {
  if (!(error instanceof GopayError)) return false;
  if (error.code === 'PAYMENT_013') return true;
  if (!error.code.startsWith('NETWORK_')) return false;
  return error.httpStatus === undefined || error.httpStatus >= 500;
}

const pickAgain = (error: unknown) =>
  error instanceof GopayError && error.code === 'PAYMENT_011'
    ? 'Payment cancelled. Pick a method and try again.'
    : `${shortError(error)}. Pick a method and try again.`;

export function DemoCheckout(props: { settings: DemoSettings; onClose: () => void }) {
  const { settings, onClose } = props;
  const palette = usePalette();
  const amount = chargedAmount(settings);

  // Opening: a counter that opens a new payment each time it moves (`reopen`).
  const [openCount, setOpenCount] = useState(0);
  const [opening, setOpening] = useState(true);
  const [openError, setOpenError] = useState<string | null>(null);
  const [session, setSession] = useState<PaymentSession | null>(null);
  const sessionRef = useRef<PaymentSession | null>(null);
  const returnUrlRef = useRef<string | undefined>(undefined);

  const [method, setMethod] = useState<Method>('card');
  /**
   * Whether the device can pay with its wallet, asked once after the first `initialize`; `null`
   * until it answers, and for good when the configuration keeps `initialize` from running.
   */
  const [walletAvailable, setWalletAvailable] = useState<boolean | null>(null);
  const walletAsked = useRef(false);
  const [formValid, setFormValid] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [qr, setQr] = useState<QrPaymentDetails | null>(null);
  /** A manual 3DS challenge that closed while the wait goes on: the shopper may give up. */
  const [challengeClosed, setChallengeClosed] = useState(false);

  const mounted = useRef(true);
  /** The current attempt's charge went out, which decides what an error means. */
  const chargeSent = useRef(false);
  /** The current payment is over, so the checkout needs a new one. */
  const spent = useRef(false);
  /** The shopper gave up on a closed manual challenge; the session is closing. */
  const gaveUp = useRef(false);
  /** Pay or Refresh is running: set before the first await, so a second tap is refused at once. */
  const inFlight = useRef(false);
  /** The number of the current attempt; callbacks of an earlier one compare it and do nothing. */
  const attemptRef = useRef(0);
  /** Whether the attempt is still the current one and the checkout is still on screen. */
  const live = (attempt: number) => mounted.current && attemptRef.current === attempt;

  /** Opens a new payment: the effect below runs again. */
  const reopen = useCallback(() => {
    setOpening(true);
    setOpenError(null);
    setOpenCount((n) => n + 1);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Opens the checkout's payment: initialize (safe to repeat: with the same config the sessions
  // stay), the merchant backend creates the payment, the SDK starts its session. One that resolves
  // after the checkout was left closes its session; the payment stays CREATED and times out.
  // After the first `initialize` the device is asked once whether it has a wallet (Android answers
  // false before `initialize`): a device without one does not show the row. The native SDKs answer
  // false where the device cannot tell.
  useEffect(() => {
    let current = true;
    (async () => {
      try {
        if (DemoConfig.problem) throw new Error(DemoConfig.problem);
        GopaySDK.initialize(DemoConfig.sdkConfig);
        if (!walletAsked.current) {
          walletAsked.current = true;
          GopaySDK.isWalletAvailable().then(
            (available) => mounted.current && setWalletAvailable(available),
            () => mounted.current && setWalletAvailable(false)
          );
        }
        const created = await createPayment(amount, 'CZK');
        // Left before the payment existed: no session is started for it (it stays CREATED).
        if (!current) return;
        const started = await GopaySDK.startPaymentSession({
          paymentId: created.paymentId,
          paymentSecret: created.paymentSecret,
        });
        if (!current) {
          await started.close();
          return;
        }
        sessionRef.current = started;
        returnUrlRef.current = created.returnUrl;
        setSession(started);
      } catch (error) {
        if (current) setOpenError(`Couldn't prepare your order: ${shortError(error)}`);
      } finally {
        if (current) setOpening(false);
      }
    })();
    return () => {
      current = false;
    };
  }, [openCount, amount]);

  // Leaving the checkout closes its session. A payment left unpaid stays CREATED and times out.
  useEffect(
    () => () => {
      sessionRef.current?.close().catch(() => {});
      sessionRef.current = null;
    },
    []
  );

  /** Closes the session of a payment that is over and opens a new one behind the screen. */
  const replaceSpentPayment = useCallback(async () => {
    if (!spent.current) return;
    spent.current = false;
    const old = sessionRef.current;
    sessionRef.current = null;
    setSession(null);
    await old?.close().catch(() => {});
    if (mounted.current) reopen();
  }, [reopen]);

  /**
   * `awaitChargeState` until the charge is decided. In `'manual'` mode the app opens the challenge
   * itself with `handle3dsVerification`; in `'automatic'` mode the SDK does. A failed charge
   * (`PAYMENT_006`) is the failure screen and spends the payment; one still undecided after the
   * initial 30 s (`PAYMENT_007`) is the pending screen with Refresh. Anything else propagates.
   */
  const settle = async (handle: PaymentSession, attempt: number): Promise<Outcome> => {
    setBusy('Confirming payment…');
    try {
      const charge = await handle.awaitChargeState({
        threeDSMode: settings.threeDSMode,
        returnUrl: returnUrlRef.current,
        onStateChange: (c) => {
          if (live(attempt) && c.state !== 'ACTION_REQUIRED') setBusy('Confirming payment…');
        },
        onActionRequired: (redirectUrl) => {
          if (!live(attempt)) return;
          setBusy('Verifying with your bank…');
          if (settings.threeDSMode !== 'manual') return;
          handle
            .handle3dsVerification({ redirectUrl, returnUrl: returnUrlRef.current })
            .then(() => {
              // The wait may have ended before the challenge closed: then this changes nothing.
              if (live(attempt)) setBusy('Confirming payment…');
            })
            .catch((error) => {
              if (!live(attempt)) return;
              // The wait goes on: the shopper may have confirmed before closing it.
              setBusy('Challenge closed, waiting for the bank…');
              setBanner(shortError(error));
              setChallengeClosed(true);
            });
        },
      });
      return { state: charge.state, charge, paymentId: handle.paymentId };
    } catch (error) {
      if (error instanceof GopayError && error.code === 'PAYMENT_006') {
        spent.current = true;
        const charge = error.chargeState;
        return {
          state: 'FAILED',
          charge,
          message: charge?.failReason ?? error.message,
          paymentId: handle.paymentId,
        };
      }
      if (error instanceof GopayError && error.code === 'PAYMENT_007') {
        const charge = error.chargeState;
        return { state: charge?.state ?? 'PROCESSING', charge, paymentId: handle.paymentId };
      }
      throw error;
    } finally {
      if (live(attempt)) setChallengeClosed(false);
    }
  };

  /** Charge, then settle: the same tail for every method that charges. */
  const runCharge = async (
    handle: PaymentSession,
    attempt: number,
    charge: () => Promise<ChargePaymentResponse>
  ) => {
    try {
      await charge();
    } catch (error) {
      // A charge may be on the payment after all: read it like one whose answer was lost.
      if (chargeMayExist(error)) chargeSent.current = true;
      throw error;
    }
    chargeSent.current = true;
    const result = await settle(handle, attempt);
    if (live(attempt)) setOutcome(result);
  };

  /**
   * The payment was interrupted after its charge went out (a closed 3DS challenge, `PAYMENT_013`,
   * a 5xx or no answer). That is not necessarily a payment that did not happen, so the payment is
   * read with `getPaymentOutcome` before anything is offered again.
   */
  const settleAfterInterruption = async (
    first: unknown,
    handle: PaymentSession,
    attempt: number
  ) => {
    if (!live(attempt)) return;
    setBusy('Checking the payment…');
    let read;
    try {
      read = await handle.getPaymentOutcome();
    } catch (readError) {
      if (!live(attempt)) return;
      setOutcome({
        state: 'UNKNOWN',
        message: `Couldn't check the payment: ${shortError(readError)}`,
        paymentId: handle.paymentId,
        unread: true,
      });
      return;
    }
    if (!live(attempt)) return;
    switch (read.outcome) {
      case 'PAID':
        setOutcome({ state: 'SUCCEEDED', charge: read.charge, paymentId: handle.paymentId });
        return;
      case 'DECLINED':
        spent.current = true;
        setOutcome({
          state: 'FAILED',
          charge: read.charge,
          message: read.charge?.failReason,
          paymentId: handle.paymentId,
        });
        return;
      case 'NOT_CHARGED':
        setOutcome(null);
        setBanner(pickAgain(first));
        spent.current = read.payment.state === 'CANCELED' || read.payment.state === 'TIMEOUTED';
        return;
      default: {
        const charge = read.charge;
        if (!charge) {
          setOutcome({ state: 'UNKNOWN', paymentId: handle.paymentId });
          return;
        }
        if (
          charge.state === 'ACTION_REQUIRED' &&
          first instanceof GopayError &&
          first.code === 'PAYMENT_011'
        ) {
          // The shopper closed the bank's challenge: no failure, but this payment is given up.
          setOutcome(null);
          setBanner(pickAgain(first));
          spent.current = true;
          return;
        }
        try {
          const settled = await settle(handle, attempt);
          if (live(attempt)) setOutcome(settled);
        } catch (waitError) {
          if (!live(attempt)) return;
          if (waitError instanceof GopayError && waitError.code === 'PAYMENT_011') {
            setOutcome(null);
            setBanner(pickAgain(waitError));
            spent.current = true;
            return;
          }
          const unread =
            !(waitError instanceof GopayError) || waitError.code.startsWith('NETWORK_');
          setOutcome({
            state: charge.state,
            charge,
            message: unread
              ? `Couldn't check the payment: ${shortError(waitError)}`
              : shortError(waitError),
            paymentId: handle.paymentId,
            unread,
          });
        }
      }
    }
  };

  const payWithCard = async (handle: PaymentSession, attempt: number) => {
    setBusy('Encrypting card…');
    let jwe: string;
    try {
      // Turns the form's onSubmit validation on itself: an invalid card shows its errors.
      jwe = await GopaySDK.submitCardForm(FORM_ID);
    } catch (error) {
      if (error instanceof GopayError && error.code === 'VALIDATION_007') return;
      if (error instanceof GopayError && error.code === 'VALIDATION_008') {
        // Nothing typed yet, or the SDK wiped the card after the previous successful submit.
        setBanner('Please enter your card details and try again.');
        return;
      }
      throw error;
    }
    setBusy('Authorizing…');
    // The browser data is left to the SDK, which derives it from the device.
    await runCharge(handle, attempt, () =>
      handle.chargeWithEncryptedCard(jwe, { challengePreference: settings.challengePreference })
    );
  };

  const payWithWallet = async (handle: PaymentSession, attempt: number) => {
    setBusy(`Waiting for ${WALLET}…`);
    await runCharge(handle, attempt, () =>
      handle.chargeWithWallet({ challengePreference: settings.challengePreference })
    );
  };

  /** The transfer details of the checkout's payment. They charge nothing. */
  const showBankTransfer = async (handle: PaymentSession) => {
    setBusy('Fetching transfer details…');
    setQr(await handle.getQrPaymentInfo('png'));
  };

  /**
   * Starts an attempt unless one runs: the ref is set before anything awaits, so a second tap that
   * arrives before React renders `busy` is refused. Returns the attempt's number, or null.
   */
  const beginAttempt = (): number | null => {
    if (inFlight.current) return null;
    inFlight.current = true;
    attemptRef.current += 1;
    return attemptRef.current;
  };

  /**
   * Ends the attempt, unless it ended already and another one runs: its late callbacks no longer
   * change the checkout.
   */
  const endAttempt = (attempt: number) => {
    if (attemptRef.current !== attempt) return;
    attemptRef.current += 1;
    inFlight.current = false;
  };

  const pay = async () => {
    const handle = sessionRef.current;
    if (!handle) return;
    const attempt = beginAttempt();
    if (attempt === null) return;
    setBusy('Processing…');
    setBanner(null);
    chargeSent.current = false;
    gaveUp.current = false;
    try {
      if (method === 'card') await payWithCard(handle, attempt);
      else if (method === 'wallet') await payWithWallet(handle, attempt);
      else await showBankTransfer(handle);
    } catch (error) {
      if (!live(attempt)) {
        // Left the checkout, or the attempt was settled already (a paid payment found by giveUp).
      } else if (gaveUp.current) {
        setBanner('Payment cancelled.');
      } else if (chargeSent.current) {
        await settleAfterInterruption(error, handle, attempt);
      } else if (error instanceof GopayError && error.code === 'PAYMENT_011') {
        // The wallet's sheet closed before its charge went out: nothing was sent.
        setBanner(pickAgain(error));
      } else {
        setBanner(shortError(error));
      }
    }
    const current = live(attempt);
    endAttempt(attempt);
    if (!current) return;
    setBusy(null);
    setChallengeClosed(false);
    await replaceSpentPayment();
  };

  /**
   * A closed manual challenge: the shopper wants to give up. The shopper may have confirmed the
   * challenge before closing it, so the payment is read first: only one that was not charged, or
   * whose charge still waits for the challenge, is cancelled (closing the session ends the wait with
   * AUTH_013, and `pay` opens a new payment). A paid or declined one is shown as such.
   */
  const giveUp = async () => {
    const handle = sessionRef.current;
    const attempt = attemptRef.current;
    if (!handle || !inFlight.current) return;
    setChallengeClosed(false);
    setBusy('Checking the payment…');
    let read;
    try {
      read = await handle.getPaymentOutcome();
    } catch (error) {
      if (!live(attempt)) return;
      setBusy('Challenge closed, waiting for the bank…');
      setBanner(`Couldn't check the payment: ${shortError(error)}`);
      setChallengeClosed(true);
      return;
    }
    if (!live(attempt)) return;
    const waitsForChallenge =
      read.outcome === 'UNDECIDED' && read.charge?.state === 'ACTION_REQUIRED';
    if (read.outcome === 'NOT_CHARGED' || waitsForChallenge) {
      gaveUp.current = true;
      spent.current = true;
      await handle.close().catch(() => {});
      return;
    }
    if (read.outcome === 'PAID') {
      // Paid after all: the result, and the attempt's wait no longer changes the checkout.
      setOutcome({ state: 'SUCCEEDED', charge: read.charge, paymentId: handle.paymentId });
      endAttempt(attempt);
      setBusy(null);
      return;
    }
    if (read.outcome === 'DECLINED') {
      spent.current = true;
      setOutcome({
        state: 'FAILED',
        charge: read.charge,
        message: read.charge?.failReason,
        paymentId: handle.paymentId,
      });
      endAttempt(attempt);
      setBusy(null);
      await replaceSpentPayment();
      return;
    }
    // Still being decided: the wait goes on and shows the result.
    setBusy('The bank is deciding…');
    setBanner('The payment is being processed and can no longer be cancelled.');
  };

  /** Waits for the charge again: the pending result's Refresh. */
  const refresh = async () => {
    const handle = sessionRef.current;
    if (!handle) return;
    const attempt = beginAttempt();
    if (attempt === null) return;
    setBusy('Refreshing…');
    try {
      const settled = await settle(handle, attempt);
      if (live(attempt)) setOutcome(settled);
    } catch (error) {
      await settleAfterInterruption(error, handle, attempt);
    }
    const current = live(attempt);
    endAttempt(attempt);
    if (!current) return;
    setBusy(null);
    await replaceSpentPayment();
  };

  const pickMethod = (next: Method) => {
    if (inFlight.current) return;
    setMethod(next);
    setBanner(null);
    setQr(null);
  };

  if (outcome) {
    return (
      <CheckoutResult
        outcome={outcome}
        amount={amount}
        busy={busy}
        onRefresh={refresh}
        onAgain={() => {
          setOutcome(null);
          setFormValid(false);
        }}
        onDone={onClose}
      />
    );
  }

  const canPay =
    !!session &&
    !busy &&
    !opening &&
    (method !== 'wallet' || walletAvailable === true) &&
    (method !== 'bankTransfer' || !qr);
  const payTitle =
    method === 'bankTransfer'
      ? 'Show transfer details'
      : method === 'wallet'
        ? `Pay with ${WALLET}`
        : `Pay ${formatCzk(amount)}`;
  const status = busy ?? (opening ? 'Preparing your order…' : null);

  return (
    <Screen testID="checkout">
      <Header title="Checkout" onBack={onClose} />
      <EnvironmentBadge />

      <Surface>
        <Text style={[styles.sectionTitle, { color: palette.ink }]}>Your order</Text>
        <View style={styles.row}>
          <Text style={{ color: palette.ink }}>GoPay SDK demo order</Text>
          <Text style={{ color: palette.ink }}>{formatCzk(amount)}</Text>
        </View>
        <View style={[styles.row, styles.total, { borderTopColor: palette.line }]}>
          <Text style={[styles.strong, { color: palette.ink }]}>Total</Text>
          <Text testID="checkout total" style={[styles.strong, { color: palette.ink }]}>
            {formatCzk(amount)}
          </Text>
        </View>
        <Text testID="checkout payment" style={[styles.small, { color: palette.inkMuted }]}>
          {opening
            ? 'Creating the payment…'
            : session
              ? `Payment ${session.paymentId} · session started`
              : 'No payment'}
        </Text>
      </Surface>

      {openError && (
        <>
          <Banner testID="checkout error" tone="danger" text={openError} />
          {!DemoConfig.problem && (
            <Pressable
              testID="try again"
              accessibilityRole="button"
              style={[styles.secondary, { borderColor: palette.accent }]}
              onPress={reopen}>
              <Text style={{ color: palette.accent, fontWeight: '600' }}>Try again</Text>
            </Pressable>
          )}
        </>
      )}

      <Text style={[styles.sectionTitle, { color: palette.ink }]}>Payment method</Text>
      <MethodRow
        testID="method card"
        title="Credit or debit card"
        subtitle="Visa, Mastercard"
        selected={method === 'card'}
        onPress={() => pickMethod('card')}
      />
      {method === 'card' && (
        <Surface>
          {/* The form on its default theme: its colors follow the app's light or dark mode. */}
          <PaymentCardForm formId={FORM_ID} onValidityChange={setFormValid} />
          <Text style={[styles.small, { color: palette.inkMuted }]}>
            The card stays in the SDK: submitCardForm encrypts it into a JWE on the device, and the
            app only passes the JWE on. Form {formValid ? 'complete' : 'not complete yet'}.
          </Text>
        </Surface>
      )}
      {/* Only on a device that has the wallet, as the native demos. */}
      {walletAvailable && (
        <MethodRow
          testID="method wallet"
          title={WALLET}
          subtitle="The wallet's sheet opens when you pay"
          selected={method === 'wallet'}
          onPress={() => pickMethod('wallet')}
        />
      )}
      <MethodRow
        testID="method bank transfer"
        title="Bank transfer"
        subtitle="QR code and account details"
        selected={method === 'bankTransfer'}
        onPress={() => pickMethod('bankTransfer')}
      />
      {method === 'bankTransfer' && qr && <BankTransfer details={qr} />}

      {banner && <Banner testID="checkout banner" text={banner} />}

      <Pressable
        testID="pay"
        accessibilityRole="button"
        // The label is the visible text. Without one, React Native on Android leaves the "busy" it
        // wrote into the description while the order was prepared after `busy` is false again.
        accessibilityLabel={status ?? payTitle}
        accessibilityState={{ disabled: !canPay, busy: !!status }}
        disabled={!canPay}
        onPress={pay}
        style={[styles.pay, { backgroundColor: palette.accent, opacity: canPay ? 1 : 0.5 }]}>
        {status ? (
          <View style={styles.payStatus}>
            <ActivityIndicator color={palette.onAccent} />
            <Text style={[styles.payText, { color: palette.onAccent }]}>{status}</Text>
          </View>
        ) : (
          <Text style={[styles.payText, { color: palette.onAccent }]}>{payTitle}</Text>
        )}
      </Pressable>
      {challengeClosed && (
        <Pressable
          testID="give up"
          accessibilityRole="button"
          style={[styles.secondary, { borderColor: palette.danger }]}
          onPress={giveUp}>
          <Text style={{ color: palette.danger, fontWeight: '600' }}>Cancel this payment</Text>
        </Pressable>
      )}
      <Text style={[styles.small, { color: palette.inkMuted }]}>
        3DS: {settings.threeDSMode}, challenge preference {settings.challengePreference ?? 'none'}{' '}
        (set in the main menu).
      </Text>
    </Screen>
  );
}

function MethodRow(props: {
  testID: string;
  title: string;
  subtitle: string;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="radio"
      accessibilityState={{ selected: props.selected }}
      accessibilityLabel={props.title}
      accessibilityHint={props.subtitle}
      onPress={props.onPress}
      style={[
        styles.method,
        {
          backgroundColor: palette.surface,
          borderColor: props.selected ? palette.accent : palette.line,
        },
      ]}>
      <View
        style={[styles.radio, { borderColor: props.selected ? palette.accent : palette.inkMuted }]}>
        {props.selected && <View style={[styles.radioDot, { backgroundColor: palette.accent }]} />}
      </View>
      <View style={styles.flex}>
        <Text style={[styles.strong, { color: palette.ink }]}>{props.title}</Text>
        <Text style={[styles.small, { color: palette.inkMuted }]}>{props.subtitle}</Text>
      </View>
    </Pressable>
  );
}

/** The recipient and the QR code of `getQrPaymentInfo('png')`, for a transfer from a bank's app. */
function BankTransfer(props: { details: QrPaymentDetails }) {
  const palette = usePalette();
  const { details } = props;
  const local = details.recipient.bankAccount?.local;
  const international = details.recipient.bankAccount?.international;
  const image = details.qrCode.spayd ?? details.qrCode.paybysquare ?? details.qrCode.sepa;
  const rows: [string, string | undefined][] = [
    ['Recipient', details.recipient.name],
    [
      'Account',
      local &&
        `${local.prefix && local.prefix !== '0' ? `${local.prefix}-` : ''}${local.accountNumber}/${local.bankCode}`,
    ],
    ['Variable symbol', local?.variableSymbol],
    ['IBAN', international?.iban],
    ['BIC', international?.bic],
    ['Amount', `${formatCzk(details.amount)} (${details.currency})`],
  ];
  return (
    <Surface>
      <Text style={[styles.sectionTitle, { color: palette.ink }]}>Transfer details</Text>
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text style={{ color: palette.inkMuted }}>{label}</Text>
            <Text selectable style={{ color: palette.ink }}>
              {value}
            </Text>
          </View>
        ))}
      {image && (
        <Image
          testID="transfer qr"
          accessibilityLabel="QR code for the transfer"
          style={styles.qr}
          resizeMode="contain"
          source={{ uri: image.startsWith('data:') ? image : `data:image/png;base64,${image}` }}
        />
      )}
      <Text style={[styles.small, { color: palette.inkMuted }]}>
        Showing the details charges nothing; the same payment can still be paid by card.
      </Text>
    </Surface>
  );
}

/** The result of the payment, as `CheckoutResultView` and `CheckoutResultScreen` of the native demos. */
function CheckoutResult(props: {
  outcome: Outcome;
  amount: number;
  busy: string | null;
  onRefresh: () => void;
  onAgain: () => void;
  onDone: () => void;
}) {
  const palette = usePalette();
  const { outcome } = props;
  const [details, setDetails] = useState(false);
  const success = outcome.state === 'SUCCEEDED';
  const failure = outcome.state === 'FAILED';
  const title = success
    ? 'Payment successful'
    : failure
      ? 'Payment declined'
      : outcome.unread
        ? "Couldn't check the payment"
        : outcome.message
          ? 'Payment not finished'
          : 'Payment pending';
  const color = success ? palette.success : failure ? palette.danger : palette.warning;
  const text = success
    ? `${formatCzk(props.amount)} was paid. Thank you for your order.`
    : failure
      ? 'The bank declined the payment. A new order is ready: pick a method and try again.'
      : outcome.unread
        ? 'The charge went out, but its state could not be read. Refresh to check again.'
        : 'The bank has not decided yet. Refresh to check again.';

  return (
    <Screen testID="checkout result">
      <View style={styles.result}>
        <Text style={[styles.resultMark, { color }]}>{success ? '✓' : failure ? '✕' : '…'}</Text>
        <Text
          testID="result title"
          accessibilityRole="header"
          style={[styles.resultTitle, { color: palette.ink }]}>
          {title}
        </Text>
        <Text style={[styles.resultText, { color: palette.inkMuted }]}>{text}</Text>
        {outcome.message && (
          <Text style={[styles.resultText, { color: palette.ink }]}>{outcome.message}</Text>
        )}
        <Text testID="result state" style={[styles.small, { color: palette.inkMuted }]}>
          Payment {outcome.paymentId} · charge {outcome.state}
        </Text>
      </View>

      {!success && !failure && (
        <Pressable
          testID="refresh"
          accessibilityRole="button"
          disabled={!!props.busy}
          style={[styles.pay, { backgroundColor: palette.accent }]}
          onPress={props.onRefresh}>
          <Text style={[styles.payText, { color: palette.onAccent }]}>
            {props.busy ?? 'Refresh'}
          </Text>
        </Pressable>
      )}
      {success ? (
        <Pressable
          testID="done"
          accessibilityRole="button"
          style={[styles.pay, { backgroundColor: palette.accent }]}
          onPress={props.onDone}>
          <Text style={[styles.payText, { color: palette.onAccent }]}>Back to the menu</Text>
        </Pressable>
      ) : (
        <Pressable
          testID="try another method"
          accessibilityRole="button"
          style={[styles.secondary, { borderColor: palette.accent }]}
          onPress={props.onAgain}>
          <Text style={{ color: palette.accent, fontWeight: '600' }}>Try another method</Text>
        </Pressable>
      )}

      <Pressable
        testID="developer details"
        accessibilityRole="button"
        accessibilityState={{ expanded: details }}
        onPress={() => setDetails(!details)}>
        <Text style={{ color: palette.accent }}>{details ? '▾' : '▸'} Developer details</Text>
      </Pressable>
      {details && (
        <Text
          selectable
          style={[styles.json, { color: palette.ink, backgroundColor: palette.surface }]}>
          {toJson(outcome.charge ?? null)}
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionTitle: { fontSize: 17, fontWeight: '600', marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  total: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  strong: { fontSize: 16, fontWeight: '600' },
  small: { fontSize: 12 },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  pay: { borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 4 },
  payStatus: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  payText: { fontSize: 17, fontWeight: '600' },
  secondary: { borderWidth: 1.5, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  qr: { width: 200, height: 200, alignSelf: 'center', backgroundColor: '#FFFFFF' },
  result: { alignItems: 'center', gap: 8, paddingVertical: 32 },
  resultMark: { fontSize: 56, fontWeight: '700' },
  resultTitle: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  resultText: { fontSize: 15, textAlign: 'center' },
  json: { fontFamily: monospace, fontSize: 11, padding: 12, borderRadius: 8 },
});
