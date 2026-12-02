/** The config plugin, `app.plugin.js`: the Apple Pay entitlement and nothing else. */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

type ExpoConfig = { name: string; slug: string; mods?: Record<string, Record<string, Mod>> };
type Mod = (config: object) => Promise<{ modResults: Record<string, unknown> }>;
type Plugin = (config: ExpoConfig, props?: unknown) => ExpoConfig;

const repoRoot = join(__dirname, '..', '..');
const plugin: Plugin = require(join(repoRoot, 'app.plugin.js'));
const pkg = require(join(repoRoot, 'package.json'));

const IN_APP_PAYMENTS = 'com.apple.developer.in-app-payments';

const baseConfig = (): ExpoConfig => ({ name: 'app', slug: 'app' });

/** Runs the entitlements mod the plugin added on `entitlements`, as prebuild does. */
async function entitlementsAfter(props: unknown, entitlements: Record<string, unknown> = {}) {
  const config = plugin(baseConfig(), props);
  const mod = config.mods?.ios?.entitlements;
  if (!mod) throw new Error('no entitlements mod');
  const result = await mod({
    ...config,
    modResults: entitlements,
    modRequest: { platform: 'ios', modName: 'entitlements' },
  });
  return result.modResults;
}

describe('the config plugin', () => {
  it('is the file package.json publishes', () => {
    expect(pkg.files).toContain('app.plugin.js');
  });

  it('is what Expo finds under the package name, as app.json gives it', () => {
    // An app with the package in node_modules, resolved by Expo's own plugin resolver.
    const { resolvePluginForModule } = require('@expo/config-plugins/build/utils/plugin-resolver');
    const app = mkdtempSync(join(tmpdir(), 'gopay-plugin-'));
    try {
      const scope = join(app, 'node_modules', '@gopaycz');
      mkdirSync(scope, { recursive: true });
      symlinkSync(repoRoot, join(scope, 'gopay-react-native-sdk'), 'dir');

      const resolved = resolvePluginForModule(app, pkg.name);

      expect(resolved.isPluginFile).toBe(true);
      expect(require(resolved.filePath)).toBe(plugin);
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  });

  it.each([undefined, null, {}, { merchantIdentifier: [] }])('changes nothing for %p', (props) => {
    const config = plugin(baseConfig(), props);

    expect(config.mods).toBeUndefined();
  });

  it('writes one Merchant ID into the entitlement as an array', async () => {
    await expect(
      entitlementsAfter({ merchantIdentifier: 'merchant.com.gopay.sdk' })
    ).resolves.toEqual({ [IN_APP_PAYMENTS]: ['merchant.com.gopay.sdk'] });
  });

  it('writes several, after the ones the entitlement has, each once, and keeps the rest', async () => {
    const after = await entitlementsAfter(
      { merchantIdentifier: ['merchant.a', ' merchant.b ', 'merchant.a'] },
      { [IN_APP_PAYMENTS]: ['merchant.b', 'merchant.x'], 'aps-environment': 'development' }
    );

    expect(after).toEqual({
      [IN_APP_PAYMENTS]: ['merchant.b', 'merchant.x', 'merchant.a'],
      'aps-environment': 'development',
    });
  });

  it('takes an entitlement that holds one ID as a string', async () => {
    await expect(
      entitlementsAfter({ merchantIdentifier: 'merchant.b' }, { [IN_APP_PAYMENTS]: 'merchant.a' })
    ).resolves.toEqual({ [IN_APP_PAYMENTS]: ['merchant.a', 'merchant.b'] });
  });

  it('changes nothing when it runs again on its own output', async () => {
    const once = await entitlementsAfter({ merchantIdentifier: ['merchant.a', 'merchant.b'] });

    await expect(
      entitlementsAfter({ merchantIdentifier: ['merchant.a', 'merchant.b'] }, { ...once })
    ).resolves.toEqual(once);
  });

  it('is no run-once plugin: listed twice, it writes the IDs of both entries', async () => {
    const twice = plugin(plugin(baseConfig(), { merchantIdentifier: 'merchant.a' }), {
      merchantIdentifier: 'merchant.b',
    });
    const result = await twice.mods!.ios.entitlements({
      ...twice,
      modResults: {},
      modRequest: { platform: 'ios', modName: 'entitlements' },
    });

    // Expo runs the mod of the later entry first.
    expect(result.modResults).toEqual({ [IN_APP_PAYMENTS]: ['merchant.b', 'merchant.a'] });
  });

  it.each(['merchant.a', ['merchant.a'], 42, true])(
    'throws for options that are no object: %p',
    (props) => {
      expect(() => plugin(baseConfig(), props)).toThrow(/options must be an object/);
    }
  );

  it.each([
    [{ merchantIdentifier: null }],
    [{ merchantIdentifier: '' }],
    [{ merchantIdentifier: '  ' }],
    [{ merchantIdentifier: 42 }],
    [{ merchantIdentifier: ['merchant.a', null] }],
  ])('throws for a merchantIdentifier that is no ID: %p', (props) => {
    expect(() => plugin(baseConfig(), props)).toThrow(/merchantIdentifier must be/);
  });

  it('throws for an option it does not know, so that a typo does not pass unnoticed', () => {
    expect(() => plugin(baseConfig(), { merchantId: 'merchant.a' })).toThrow(
      /unknown option merchantId/
    );
  });

  it('touches no Android file and no platform version', () => {
    const config = plugin(baseConfig(), { merchantIdentifier: 'merchant.a' });

    expect(Object.keys(config.mods ?? {})).toEqual(['ios']);
    expect(Object.keys(config.mods?.ios ?? {})).toEqual(['entitlements']);
  });
});
