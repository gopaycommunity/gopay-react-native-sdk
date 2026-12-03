import {
  GopayError,
  GopaySDK,
  PaymentCardForm,
  type GopayConfig,
} from '@gopaycz/gopay-react-native-sdk';
import { useState } from 'react';
import {
  I18nManager,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeError, describeJwe } from './describe';
import { usePalette } from './palette';

/** Its own id, so that it never meets the form of the main screen. */
const FORM_ID = 'keyboard-checkout';

type DismissMode = 'none' | 'on-drag' | 'interactive';
const DISMISS_MODES: DismissMode[] =
  Platform.OS === 'ios' ? ['on-drag', 'interactive', 'none'] : ['on-drag', 'none'];

const next = <T,>(values: readonly T[], value: T) =>
  values[(values.indexOf(value) + 1) % values.length]!;

/**
 * A checkout as an app builds it: a ScrollView with content above the card form, the form near the
 * bottom and the pay button under it. It is for checking the keyboard, the focus, accessibility,
 * RTL and the font size by hand (README, "Keyboard, focus and accessibility"). The switches set
 * what the integrator sets; the defaults are the README's recommendation.
 */
export function KeyboardCheckout(props: { config: GopayConfig; onClose: () => void }) {
  const { config, onClose } = props;
  const palette = usePalette();
  // The safe area, as on the other screens; `insets` below is the scroll view's keyboard switch.
  const safe = useSafeAreaInsets();
  const ink = { color: palette.ink };
  const muted = [styles.small, { color: palette.inkMuted }];
  const input = [styles.input, { borderColor: palette.line, color: palette.ink }];
  // What the README recommends: the keyboard avoiding view on Android, the scroll view's own
  // keyboard insets on iOS.
  const [avoiding, setAvoiding] = useState(Platform.OS === 'android');
  const [insets, setInsets] = useState(true);
  const [dismissMode, setDismissMode] = useState<DismissMode>('on-drag');
  const [mounted, setMounted] = useState(true);
  // What takes the form's place when it is unmounted: a text, or a TextInput that wants the focus.
  const [replacement, setReplacement] = useState<'text' | 'autoFocus'>('text');
  const [themed, setThemed] = useState(false);
  const [rtlSubtree, setRtlSubtree] = useState(false);
  const [email, setEmail] = useState('');
  const [isValid, setIsValid] = useState<boolean>();
  const [output, setOutput] = useState('');

  const run = (label: string, call: () => Promise<string> | string) => async () => {
    setOutput(`${label}…`);
    try {
      setOutput(`${label}: ${await call()}`);
    } catch (error) {
      setOutput(
        `${label}: ${error instanceof GopayError ? 'GopayError' : 'error'} ${describeError(error)}`
      );
    }
  };

  const pay = run('pay', async () => describeJwe(await GopaySDK.submitCardForm(FORM_ID)));

  const switches: [string, string, () => void][] = [
    ['KeyboardAvoidingView', avoiding ? 'on' : 'off', () => setAvoiding(!avoiding)],
    ['keyboardDismissMode', dismissMode, () => setDismissMode(next(DISMISS_MODES, dismissMode))],
    ['form', mounted ? 'mounted' : 'unmounted', () => setMounted(!mounted)],
    [
      'unmounted form becomes',
      replacement === 'text' ? 'a text' : 'a TextInput with autoFocus',
      () => setReplacement(replacement === 'text' ? 'autoFocus' : 'text'),
    ],
    ['theme', themed ? 'custom' : 'default', () => setThemed(!themed)],
    ['direction (subtree)', rtlSubtree ? 'rtl' : 'inherit', () => setRtlSubtree(!rtlSubtree)],
  ];
  if (Platform.OS === 'ios') {
    switches.splice(1, 0, [
      'automaticallyAdjustKeyboardInsets',
      insets ? 'on' : 'off',
      () => setInsets(!insets),
    ]);
  }

  const buttons: [string, () => void][] = [
    [
      'initialize',
      run('initialize', async () => {
        await GopaySDK.initialize(config);
        return 'OK';
      }),
    ],
    ['Keyboard.dismiss()', () => Keyboard.dismiss()],
    [
      'clearCardFormData',
      run('clearCardFormData', () => {
        GopaySDK.clearCardFormData(FORM_ID);
        return 'cleared';
      }),
    ],
    [
      I18nManager.isRTL ? 'forceRTL(false)' : 'forceRTL(true)',
      () => {
        I18nManager.allowRTL(true);
        I18nManager.forceRTL(!I18nManager.isRTL);
        setOutput('Close the app and open it again for the direction to apply.');
      },
    ],
    ['close', onClose],
  ];

  const content = (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: safe.top + 12,
          paddingBottom: safe.bottom + 24,
          paddingLeft: safe.left + 16,
          paddingRight: safe.right + 16,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={dismissMode}
      automaticallyAdjustKeyboardInsets={Platform.OS === 'ios' && insets}>
      <Text style={[styles.title, ink]}>Keyboard checkout</Text>
      <Text style={muted}>
        isRTL {String(I18nManager.isRTL)} · form valid: {String(isValid)}
      </Text>
      <View style={styles.buttons}>
        {switches.map(([title, value, onPress]) => (
          <Pressable
            key={title}
            testID={`kc ${title}`}
            style={[styles.button, { backgroundColor: palette.switchButton }]}
            onPress={onPress}>
            <Text style={[styles.buttonText, { color: palette.onButton }]}>
              {title}: {value}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.buttons}>
        {buttons.map(([title, onPress]) => (
          <Pressable
            key={title}
            testID={`kc ${title}`}
            style={[styles.button, { backgroundColor: palette.callButton }]}
            onPress={onPress}>
            <Text style={[styles.buttonText, { color: palette.onButton }]}>{title}</Text>
          </Pressable>
        ))}
      </View>
      <Text testID="kc output" style={muted}>
        {output}
      </Text>

      {/* Content above the form, so that the form sits low on the screen as on a real checkout. */}
      <View style={[styles.summary, { backgroundColor: palette.surface }]}>
        <Text style={[styles.item, ink]}>Order summary</Text>
        {['Item 1', 'Item 2', 'Item 3', 'Item 4', 'Item 5', 'Item 6', 'Shipping'].map((item) => (
          <Text key={item} style={[styles.row, ink]}>
            {item}
          </Text>
        ))}
      </View>
      <TextInput
        testID="kc email"
        style={input}
        placeholderTextColor={palette.placeholder}
        placeholder="e-mail (a React Native field)"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      <View style={rtlSubtree ? styles.rtl : undefined}>
        {mounted ? (
          <PaymentCardForm
            formId={FORM_ID}
            style={styles.form}
            theme={themed ? { inputBorderColor: '#6A1B9A', inputBorderWidth: 2 } : undefined}
            validation="live"
            onValidityChange={setIsValid}
          />
        ) : replacement === 'autoFocus' ? (
          <TextInput
            testID="kc replacement"
            style={input}
            placeholderTextColor={palette.placeholder}
            placeholder="takes the focus (autoFocus)"
            autoFocus
          />
        ) : (
          <Text style={muted}>form unmounted</Text>
        )}
      </View>

      <Pressable
        testID="kc pay"
        style={[styles.pay, { backgroundColor: palette.formButton }]}
        onPress={pay}>
        <Text style={[styles.payText, { color: palette.onButton }]}>Pay 100 CZK</Text>
      </Pressable>
      <Text style={muted}>Text under the pay button.</Text>
    </ScrollView>
  );

  // `behavior` as React Native documents it: padding on iOS, height on Android. Switched with
  // `enabled`, so that the switch keeps the form and the card in it.
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      enabled={avoiding}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {content}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flex: 1 },
  container: { padding: 16 },
  title: { fontSize: 20, fontWeight: '600' },
  small: { fontSize: 12, marginTop: 4 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  button: { borderRadius: 6, paddingVertical: 6, paddingHorizontal: 10 },
  buttonText: { fontSize: 12 },
  summary: { marginTop: 16, padding: 12, borderRadius: 8, gap: 4 },
  item: { fontSize: 16, fontWeight: '600' },
  row: { fontSize: 15, paddingVertical: 10 },
  input: { borderWidth: 1, borderRadius: 6, padding: 10, marginTop: 16 },
  rtl: { direction: 'rtl' },
  form: { marginTop: 16 },
  pay: {
    marginTop: 16,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  payText: { fontSize: 16, fontWeight: '600' },
});
