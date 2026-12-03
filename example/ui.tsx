import type { CardMetadata } from '@gopaycz/gopay-react-native-sdk';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DemoConfig } from './DemoConfig';
import { usePalette } from './palette';

// The few pieces the screens share. Everything is a plain React Native view on the screen's
// palette; no navigation or UI library, so the example shows the SDK and React Native only.

/**
 * A screen: the canvas color, the status bar of the mode, the safe area and a scroll view the
 * keyboard does not cover. The insets come from `react-native-safe-area-context` on both platforms
 * (Expo apps draw edge to edge on Android): the top and the sides keep the content off the status
 * bar, the notch and a side navigation bar in landscape; the bottom inset pads the end of the
 * content, so it scrolls under the home indicator or the navigation bar and still ends above it. On
 * iOS the scroll view moves the focused field above the keyboard
 * (`automaticallyAdjustKeyboardInsets`); on Android a `KeyboardAvoidingView` shrinks it. Dragging
 * closes the keyboard.
 */
export function Screen(props: { children: ReactNode; testID?: string }) {
  const palette = usePalette();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.flex,
        {
          backgroundColor: palette.canvas,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <KeyboardAvoidingView
        style={styles.flex}
        enabled={Platform.OS === 'android'}
        behavior={Platform.OS === 'android' ? 'height' : undefined}>
        <ScrollView
          testID={props.testID}
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}>
          {props.children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** A row with a back button and a title at the top of a screen. */
export function Header(props: { title: string; onBack: () => void }) {
  const palette = usePalette();
  return (
    <View style={styles.header}>
      <Pressable
        testID="back"
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        onPress={props.onBack}>
        <Text style={[styles.back, { color: palette.accent }]}>‹ Back</Text>
      </Pressable>
      <Text accessibilityRole="header" style={[styles.headerTitle, { color: palette.ink }]}>
        {props.title}
      </Text>
    </View>
  );
}

/** A card on the canvas. */
export function Surface(props: { children: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={[styles.surface, { backgroundColor: palette.surface }]}>{props.children}</View>
  );
}

/**
 * A choice of a few values, laid out as a segmented control: each value a radio button, the picked
 * one filled.
 */
export function Segmented<T>(props: {
  label: string;
  options: readonly { value: T; title: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const palette = usePalette();
  return (
    <View style={styles.segmentedBox}>
      <Text style={[styles.segmentedLabel, { color: palette.inkMuted }]}>{props.label}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={props.label}
        style={[styles.segmented, { borderColor: palette.accent }]}>
        {props.options.map((option) => {
          const selected = option.value === props.value;
          return (
            <Pressable
              key={option.title}
              testID={`${props.label}: ${option.title}`}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[styles.segment, selected && { backgroundColor: palette.accent }]}
              onPress={() => props.onChange(option.value)}>
              <Text
                style={[
                  styles.segmentText,
                  { color: selected ? palette.onAccent : palette.accent },
                ]}>
                {option.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Which gateway the example talks to, read-only: it comes from `.env.local` and is fixed for the
 * life of the app, so the badge can never name one gateway while the SDK talks to another.
 */
export function EnvironmentBadge() {
  const palette = usePalette();
  const name = DemoConfig.environment.toUpperCase();
  const tint =
    DemoConfig.environment === 'production'
      ? palette.danger
      : DemoConfig.environment === 'sandbox'
        ? palette.warning
        : palette.accent;
  return (
    <View
      testID="environment"
      accessible
      accessibilityLabel={`Gateway: ${name}, ${DemoConfig.host}`}
      style={[styles.badge, { borderColor: tint }]}>
      <View style={[styles.dot, { backgroundColor: tint }]} />
      <Text style={[styles.badgeName, { color: tint }]}>{name}</Text>
      <Text numberOfLines={1} style={[styles.badgeHost, { color: palette.inkMuted }]}>
        {DemoConfig.host}
      </Text>
    </View>
  );
}

/** A message across the screen: what is missing in the configuration, or what went wrong. */
export function Banner(props: { text: string; tone?: 'warning' | 'danger'; testID?: string }) {
  const palette = usePalette();
  const color = props.tone === 'danger' ? palette.danger : palette.warning;
  return (
    <View
      testID={props.testID}
      accessibilityRole="alert"
      style={[styles.banner, { borderColor: color }]}>
      <Text style={[styles.bannerText, { color: palette.ink }]}>{props.text}</Text>
    </View>
  );
}

/**
 * What `submitCardFormWithMetadata` found out about the card, as the native demos' "Card details"
 * panel: whether the card is corporate first, then the other fields, `—` for one the gateway did
 * not send.
 */
export function CardDetailsPanel(props: { metadata: CardMetadata | undefined }) {
  const palette = usePalette();
  const { metadata } = props;
  const rows: [string, string][] = metadata
    ? [
        ['Scheme', metadata.scheme],
        ['Brand', metadata.brand ?? '—'],
        ['Service type', metadata.serviceType ?? '—'],
        ['Issuer', metadata.issuer ?? '—'],
        ['Issuer country', metadata.issuerCountry ?? '—'],
      ]
    : [];
  return (
    <View
      testID="card-details"
      accessible
      style={[styles.panel, { backgroundColor: palette.canvas, borderColor: palette.line }]}>
      <Text style={[styles.panelTitle, { color: palette.ink }]}>Card details (BIN lookup)</Text>
      {metadata ? (
        <>
          <View style={styles.row}>
            <Text
              style={[
                styles.rowStrong,
                { color: metadata.corporate ? palette.warning : palette.ink },
              ]}>
              Corporate card
            </Text>
            <Text
              style={[
                styles.rowStrong,
                { color: metadata.corporate ? palette.warning : palette.ink },
              ]}>
              {metadata.corporate ? 'YES' : 'NO'}
            </Text>
          </View>
          {rows.map(([label, value]) => (
            <View key={label} style={styles.row}>
              <Text style={{ color: palette.inkMuted }}>{label}</Text>
              <Text style={{ color: palette.ink }}>{value}</Text>
            </View>
          ))}
        </>
      ) : (
        <Text style={{ color: palette.inkMuted }}>
          No metadata: the gateway does not know this card, or the lookup did not answer.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: 16,
    paddingTop: 12,
    gap: 12,
  },
  header: { gap: 8 },
  back: { fontSize: 17 },
  headerTitle: { fontSize: 28, fontWeight: '700' },
  surface: { borderRadius: 12, padding: 16, gap: 8 },
  segmentedBox: { gap: 4 },
  segmentedLabel: { fontSize: 12, textAlign: 'center' },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  segment: { flex: 1, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center' },
  segmentText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 6,
    maxWidth: '100%',
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  badgeName: { fontSize: 12, fontWeight: '700' },
  badgeHost: { fontSize: 12, flexShrink: 1 },
  banner: { borderWidth: 1, borderLeftWidth: 4, borderRadius: 8, padding: 12 },
  bannerText: { fontSize: 14 },
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, gap: 6 },
  panelTitle: { fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowStrong: { fontWeight: '700' },
});
