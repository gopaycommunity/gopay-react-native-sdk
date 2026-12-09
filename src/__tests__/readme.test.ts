// The README's "Status" names the native SDK versions the package stands on. They come from
// `gopayNativeSdkVersion` in package.json (read by the podspec and build.gradle), so raising that
// without the README fails here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const readme = readFileSync(join(root, 'README.md'), 'utf8');

describe('README', () => {
  it('names the native SDK version of package.json in its Status', () => {
    const status = readme.split(/^## Status$/m)[1]?.split(/^## /m)[0] ?? '';
    const versions = [...status.matchAll(/\(both (\d+\.\d+\.\d+)\)/g)].map((match) => match[1]);
    expect(versions).toEqual([pkg.gopayNativeSdkVersion]);
  });
});
