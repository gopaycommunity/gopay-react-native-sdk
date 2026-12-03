import type { GopayError } from '@gopaycz/gopay-react-native-sdk';

import { describeError } from './describe';

/** Who wants the lines of `errorCallback`: the console's charge log while it is on screen. */
export const errorCallbackListeners = new Set<(line: string) => void>();

/** The `errorCallback` of the example's config: every error goes to the charge log. */
export function logErrorCallback(error: GopayError): void {
  const line = `errorCallback: ${describeError(error)}`;
  for (const listener of errorCallbackListeners) listener(line);
}
