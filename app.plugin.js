// The config plugin of the package, for `expo prebuild`:
//
//   "plugins": [["@gopaycz/gopay-react-native-sdk", { "merchantIdentifier": "merchant.com.example" }]]
//
// `merchantIdentifier`, one Apple Merchant ID or several, goes into the iOS entitlement
// `com.apple.developer.in-app-payments`, which Apple Pay needs: the Merchant ID the gateway sends
// for a payment has to be one of them, otherwise `chargeWithWallet` throws `PAYMENT_004`. IDs the
// entitlement has already stay. Without `merchantIdentifier` the plugin changes nothing.
//
// The plugin writes nothing for Android. It sets no minimum platform version either; the Expo
// templates the package supports meet the package's minimums.
//
// It is no run-once plugin: listed twice, each entry adds its Merchant IDs, and running it again
// on its own output changes nothing.

const { withEntitlementsPlist } = require('expo/config-plugins');

const pkg = require('./package.json');

const IN_APP_PAYMENTS = 'com.apple.developer.in-app-payments';
const OPTIONS = ['merchantIdentifier'];

/** The Merchant IDs of the option, each a non-empty string; throws for anything else. */
function merchantIdentifiers(value) {
  if (value === undefined) return [];
  const ids = Array.isArray(value) ? value : [value];
  for (const id of ids) {
    if (typeof id !== 'string' || id.trim() === '') {
      throw new Error(
        `${pkg.name}: merchantIdentifier must be an Apple Merchant ID or an array of them, ` +
          `got ${JSON.stringify(value)}`
      );
    }
  }
  return ids.map((id) => id.trim());
}

/** The entitlement's Merchant IDs with `ids` added after them, each once. */
function withMerchantIdentifiers(existing, ids) {
  return [...new Set([...asList(existing), ...ids])];
}

/** An entitlement value as a list: an array as it is, a single value in one, none as empty. */
function asList(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined) return [];
  return [value];
}

function withGopay(config, props) {
  const options = props ?? {};
  if (typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(`${pkg.name}: the plugin's options must be an object`);
  }
  // A misspelt option would otherwise set nothing without a word.
  for (const key of Object.keys(options)) {
    if (!OPTIONS.includes(key)) {
      throw new Error(`${pkg.name}: unknown option ${key}; the plugin takes ${OPTIONS.join(', ')}`);
    }
  }
  const ids = merchantIdentifiers(options.merchantIdentifier);
  if (ids.length === 0) return config;
  return withEntitlementsPlist(config, (modConfig) => {
    modConfig.modResults[IN_APP_PAYMENTS] = withMerchantIdentifiers(
      modConfig.modResults[IN_APP_PAYMENTS],
      ids
    );
    return modConfig;
  });
}

module.exports = withGopay;
