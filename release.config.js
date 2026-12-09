// semantic-release, run by hand from the `release` step of bitbucket-pipelines.yml, as in the
// native SDKs. It computes the version from the commits since the last tag, writes it into
// package.json and package-lock.json, writes CHANGELOG.md, commits them as
// "chore(release): X.Y.Z [skip ci]" and tags the commit X.Y.Z. It publishes nothing: npm gets the
// version from the GitHub mirror (.github/workflows/npm-publish.yml) once the tag is there.
//
// The tag is the bare version: the podspec reads `s.version` from package.json and uses it as the
// git tag of `s.source`.

// The transform of conventional-changelog-angular 8.3.1 (src/writer.js), except that "#123" and
// "@name" in a subject stay plain text instead of becoming links to the repository host. The same
// as in release.config.js of the iOS and Android SDKs.
const transform = (commit) => {
  let discard = true;
  const notes = commit.notes.map((note) => {
    discard = false;
    return { ...note, title: 'BREAKING CHANGES' };
  });
  let { type } = commit;

  if (commit.type === 'feat') {
    type = 'Features';
  } else if (commit.type === 'fix') {
    type = 'Bug Fixes';
  } else if (commit.type === 'perf') {
    type = 'Performance Improvements';
  } else if (commit.type === 'revert' || commit.revert) {
    type = 'Reverts';
  } else if (discard) {
    return undefined;
  } else if (commit.type === 'docs') {
    type = 'Documentation';
  } else if (commit.type === 'style') {
    type = 'Styles';
  } else if (commit.type === 'refactor') {
    type = 'Code Refactoring';
  } else if (commit.type === 'test') {
    type = 'Tests';
  } else if (commit.type === 'build') {
    type = 'Build System';
  } else if (commit.type === 'ci') {
    type = 'Continuous Integration';
  }

  const scope = commit.scope === '*' ? '' : commit.scope;
  const shortHash =
    typeof commit.hash === 'string' ? commit.hash.substring(0, 7) : commit.shortHash;
  const { subject } = commit;
  // Like the preset, don't repeat an issue the subject already names as a reference.
  const issues =
    typeof subject === 'string' ? [...subject.matchAll(/#(\d+)/g)].map((match) => match[1]) : [];
  const references = commit.references.filter((reference) => !issues.includes(reference.issue));

  return { notes, type, scope, shortHash, subject, references };
};

module.exports = {
  branches: ['master'],
  plugins: [
    '@semantic-release/commit-analyzer',
    // Writes the version into package.json and package-lock.json (`npm version`), nothing else.
    ['@semantic-release/npm', { npmPublish: false }],
    [
      '@semantic-release/release-notes-generator',
      {
        // Keep internal Bitbucket URLs out of the release notes and CHANGELOG.md.
        writerOpts: {
          transform,
          finalizeContext: (context) => ({ ...context, linkReferences: false, linkCompare: false }),
        },
      },
    ],
    '@semantic-release/changelog',
    // example/ takes the package from the repository root, not from its lockfile, so the version
    // touches nothing there.
    ['@semantic-release/git', { assets: ['CHANGELOG.md', 'package.json', 'package-lock.json'] }],
  ],
  tagFormat: '${version}',
};
