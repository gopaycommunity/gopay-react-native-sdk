// Checks what `npm pack` would publish: every file the package needs, and nothing else (no tests,
// no example, no .claude, no .github, no native build output). From the repository root:
//
//   node scripts/check-pack.mjs
//
// Exits with 1 and lists the files when something is missing or does not belong. `npm pack` runs
// the `prepare` script (husky and tsc) by itself, even with --ignore-scripts, so build/ is fresh;
// the pipeline runs `npm run build` before it anyway, so that a type error reads as a build error.
// npm ignores .gitignore inside the folders that `files` names, hence the narrow patterns below:
// a checkout with ios/build/ or ios/Pods/ would otherwise publish them.
import { execFileSync } from 'node:child_process';

const output = execFileSync('npm', ['pack', '--dry-run', '--json'], {
  encoding: 'utf8',
});
const files = JSON.parse(output)[0].files.map((file) => file.path);

// What may be published: the `files` of package.json plus what npm always adds.
const allowed = [
  /^build\/.+/,
  /^src\/.+/,
  /^ios\/.+\.(swift|podspec)$/,
  /^android\/build\.gradle$/,
  /^android\/src\/main\/.+\.(kt|java|xml)$/,
  /^expo-module\.config\.json$/,
  /^app\.plugin\.js$/,
  /^package\.json$/,
  /^README\.md$/,
  /^LICENSE$/,
];
// Never published, even under an allowed folder.
const forbidden = [
  /(^|\/)__tests__\//,
  /(^|\/)__mocks__\//,
  /\.(test|spec)\.tsx?$/,
  /\.tsbuildinfo$/,
  // The GitHub workflows of the repository.
  /(^|\/)\.github\//,
  // The release: CHANGELOG.md stays in the repository and in the GitHub release of each version
  // (npm adds it only when `files` names it), release.config.js and the scripts are the pipeline's.
  /^CHANGELOG\.md$/,
  /^release\.config\.js$/,
  /^scripts\//,
  // The native tests of the bridge: the JVM tests beside android/src/main, the Swift package of
  // ios-tests/, and any test file put under ios/, where the podspec would compile it into the pod
  // of every app that uses the package.
  /^android\/src\/(?!main\/)/,
  /^ios-tests\//,
  /^ios\/(.+\/)?(Tests?\/|[^/]*Tests?\.swift$|Package\.swift$)/,
  // Native build output and dependencies of a developer's checkout (not build/ at the root).
  /^(ios|android)\/(.+\/)?(build|Pods|\.gradle|xcuserdata)\//,
];
// Must be there: the compiled entry point, the native module and its config, the config plugin.
const required = [
  'build/index.js',
  'build/index.d.ts',
  'ios/GopayReactNativeSDK.podspec',
  'android/build.gradle',
  'expo-module.config.json',
  'app.plugin.js',
  'package.json',
  'README.md',
  'LICENSE',
];

const unexpected = files.filter(
  (file) => !allowed.some((re) => re.test(file)) || forbidden.some((re) => re.test(file))
);
const missing = required.filter((file) => !files.includes(file));
const hasKotlin = files.some((file) => /^android\/src\/main\/.+\.kt$/.test(file));
const hasSwift = files.some((file) => /^ios\/.+\.swift$/.test(file));

const problems = [
  ...unexpected.map((file) => `not part of the package: ${file}`),
  ...missing.map((file) => `missing: ${file}`),
  ...(hasKotlin ? [] : ['missing: the Kotlin sources under android/src/main']),
  ...(hasSwift ? [] : ['missing: the Swift sources under ios']),
];

if (problems.length > 0) {
  console.error(`npm pack would publish a wrong package (${files.length} files):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(`npm pack: ${files.length} files, all part of the package`);
