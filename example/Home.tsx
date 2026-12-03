import { GopaySDK } from '@gopaycz/gopay-react-native-sdk';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { DemoConfig } from './DemoConfig';
import { FOR_THREE_DS, ONE_CROWN, offersThreeDSAmount, type DemoSettings } from './DemoSettings';
import { usePalette } from './palette';
import { Banner, EnvironmentBadge, Screen, Segmented, Surface } from './ui';

/**
 * The main menu, as `RootView` and `MainActivity` of the native demos: the demo checkout, the
 * developer console, what every payment is created and charged with, and the gateway.
 */
export function Home(props: {
  settings: DemoSettings;
  onSettings: (settings: DemoSettings) => void;
  onCheckout: () => void;
  onConsole: () => void;
}) {
  const palette = usePalette();
  const { settings, onSettings } = props;
  return (
    <Screen testID="home">
      <View style={styles.title}>
        <Text accessibilityRole="header" style={[styles.h1, { color: palette.ink }]}>
          GoPay SDK
        </Text>
        <Text testID="home sdk-version" style={{ color: palette.inkMuted }}>
          React Native example · native SDK {GopaySDK.version} · {Platform.OS}
        </Text>
      </View>

      {DemoConfig.problem && <Banner testID="config-problem" text={DemoConfig.problem} />}

      <Destination
        testID="demo checkout"
        title="Demo checkout"
        subtitle="An e-shop checkout from opening to the result: the card form, the wallet, bank transfer and 3DS."
        onPress={props.onCheckout}
      />
      <Destination
        testID="developer console"
        title="Developer console"
        subtitle="Call each SDK method on its own and read what it answers, with the card form, the charge and the keyboard checkout."
        onPress={props.onConsole}
      />

      <Surface>
        <Segmented<DemoSettings['challengePreference']>
          label="3DS challenge on charge"
          value={settings.challengePreference}
          options={[
            { value: 'AUTO', title: 'Auto' },
            { value: 'CHALLENGE_PREFERRED', title: 'Challenge' },
            { value: 'NO_CHALLENGE_PREFERRED', title: 'No challenge' },
          ]}
          onChange={(challengePreference) => onSettings({ ...settings, challengePreference })}
        />
        <Segmented<DemoSettings['threeDSMode']>
          label="3DS mode"
          value={settings.threeDSMode}
          options={[
            { value: 'automatic', title: 'Automatic' },
            { value: 'manual', title: 'Manual' },
          ]}
          onChange={(threeDSMode) => onSettings({ ...settings, threeDSMode })}
        />
        {offersThreeDSAmount && (
          <Segmented<number>
            label="Payment amount"
            value={settings.amount}
            options={[
              { value: ONE_CROWN, title: '1 Kč' },
              { value: FOR_THREE_DS, title: '1 000 Kč (3DS)' },
            ]}
            onChange={(amount) => onSettings({ ...settings, amount })}
          />
        )}
      </Surface>

      <EnvironmentBadge />
      <Text style={[styles.note, { color: palette.inkMuted }]}>
        Both screens talk to this gateway and share example/.env.local.
      </Text>
    </Screen>
  );
}

function Destination(props: {
  testID: string;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.title}
      accessibilityHint={props.subtitle}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.destination,
        { backgroundColor: palette.surface, opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={styles.flex}>
        <Text style={[styles.destinationTitle, { color: palette.ink }]}>{props.title}</Text>
        <Text style={{ color: palette.inkMuted }}>{props.subtitle}</Text>
      </View>
      <Text style={[styles.chevron, { color: palette.inkMuted }]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  title: { gap: 4, marginBottom: 8 },
  h1: { fontSize: 30, fontWeight: '700' },
  destination: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    padding: 16,
  },
  destinationTitle: { fontSize: 17, fontWeight: '600' },
  chevron: { fontSize: 28 },
  note: { fontSize: 12, textAlign: 'center' },
});
