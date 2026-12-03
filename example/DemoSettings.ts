import type { ChallengePreference, ThreeDSMode } from '@gopaycz/gopay-react-native-sdk';

import { DemoConfig } from './DemoConfig';

// What the main menu sets for every payment of the example, the checkout's and the console's alike,
// as `DemoAmount` and `DemoChallenge` of the native demos. Kept while the app runs.

/** 1 Kč, in minor units (haléře). The default: on production every payment is real. */
export const ONE_CROWN = 100;
/**
 * 1 000 Kč: the GoPay sandbox asks for a 3DS challenge only with a challenge card and an amount
 * over 800 CZK, and not every time.
 */
export const FOR_THREE_DS = 100_000;

/** Whether the menu offers 1 000 Kč: on the sandbox only. */
export const offersThreeDSAmount = DemoConfig.environment === 'sandbox';

export interface DemoSettings {
  /** The amount picked in the menu, in minor units. */
  amount: number;
  /**
   * Sent with every charge. `AUTO` by default, as an integration sends it; `CHALLENGE_PREFERRED`
   * asks the issuer for a challenge, `NO_CHALLENGE_PREFERRED` for none. A preference: the issuer
   * decides. `undefined` sends none (the console can switch to it).
   */
  challengePreference: ChallengePreference | undefined;
  /** `'automatic'`: the SDK opens the challenge; `'manual'`: the app does, with `handle3dsVerification`. */
  threeDSMode: ThreeDSMode;
}

export const DEFAULT_SETTINGS: DemoSettings = {
  amount: ONE_CROWN,
  challengePreference: 'AUTO',
  threeDSMode: 'automatic',
};

/** What a payment charges: the picked amount on the sandbox, 1 Kč anywhere else. */
export const chargedAmount = (settings: DemoSettings) =>
  offersThreeDSAmount ? settings.amount : ONE_CROWN;

/** An amount in minor units as the shop shows it, `1 000 Kč`. */
export function formatCzk(minor: number): string {
  const crowns = Math.floor(minor / 100);
  const hellers = minor % 100;
  const whole = String(crowns).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${whole}${hellers ? `,${String(hellers).padStart(2, '0')}` : ''}\u00a0Kč`;
}
