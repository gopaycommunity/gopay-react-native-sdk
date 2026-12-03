import { Platform, useColorScheme } from 'react-native';

// The example's colors, in one place. The app follows the system's light or dark mode, as the
// native demos do (`app.json` sets `userInterfaceStyle: "automatic"`), and every screen takes its
// colors from here. The card form has no colors from here: left on its default theme, it follows
// the same mode by itself (on Android from the app theme, which Expo's template makes DayNight).
// Text and its background keep a contrast of at least 4.5:1 (WCAG AA) in both modes.

export interface Palette {
  /** The screen behind everything. */
  canvas: string;
  /** A card or a section on the canvas. */
  surface: string;
  /** Text. */
  ink: string;
  /** Secondary text. */
  inkMuted: string;
  /** Hairlines and the borders of inputs. */
  line: string;
  /** Placeholders of the React Native inputs. */
  placeholder: string;
  /** The checkout's accent: the pay button and the picked method. */
  accent: string;
  /** Text on `accent`. */
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
  /** The console's buttons by group, as before: calls, the card form, the charge, switches. */
  callButton: string;
  formButton: string;
  chargeButton: string;
  switchButton: string;
  /** Text on the console's buttons. */
  onButton: string;
}

const light: Palette = {
  canvas: '#F2F2F7',
  surface: '#FFFFFF',
  ink: '#111111',
  inkMuted: '#5F6368',
  line: '#C7C7CC',
  placeholder: '#6C6C70',
  accent: '#0060E6',
  onAccent: '#FFFFFF',
  success: '#187A33',
  warning: '#9A5000',
  danger: '#C62828',
  callButton: '#1F4BFF',
  formButton: '#0A7D32',
  chargeButton: '#A35200',
  switchButton: '#37474F',
  onButton: '#FFFFFF',
};

const dark: Palette = {
  canvas: '#000000',
  surface: '#1C1C1E',
  ink: '#F2F2F2',
  inkMuted: '#A1A1A6',
  line: '#48484A',
  placeholder: '#8E8E93',
  accent: '#4C9AFF',
  onAccent: '#000000',
  success: '#4CC76A',
  warning: '#FFB74D',
  danger: '#FF6B6B',
  callButton: '#3D63FF',
  formButton: '#17803B',
  chargeButton: '#A3540A',
  switchButton: '#546E7A',
  onButton: '#FFFFFF',
};

/** The palette of the system's current mode; the screen renders again when the mode changes. */
export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

/** The monospaced font of each platform, for responses and logs. */
export const monospace = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
