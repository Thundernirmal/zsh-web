import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.ZSH_CONFIG_DIR ?? (fs.existsSync(path.join(repo, '.zsh-config')) ? path.join(repo, '.zsh-config') : path.join(os.homedir(), '.config/zsh'));
const manifest = JSON.parse(fs.readFileSync(path.join(repo, 'src/data/source.json'), 'utf8'));
const skip = !fs.existsSync(source) || spawnSync('git', ['-C', source, 'cat-file', '-e', `${manifest.commit}^{commit}`]).status !== 0
  ? 'Pinned Zsh source checkout is unavailable; sync:check still requires it.'
  : false;

// A copy of the extractor and its outputs, and a clone of the shell repository
// at the pinned release.
function createFixture() {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-extract-'));
  const shell = path.join(fixture, 'shell');
  const git = (...args) => execFileSync('git', ['-C', shell, ...args], { encoding: 'utf8' }).trim();
  execFileSync('git', ['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--shared', source, shell]);
  git('config', 'user.email', 'extract-test@example.invalid');
  git('config', 'user.name', 'Extractor regression test');
  git('config', 'commit.gpgsign', 'false');
  git('checkout', '--quiet', '--detach', manifest.commit);
  // The source can be without tags.
  git('tag', '--force', manifest.release, manifest.commit);
  const project = path.join(fixture, 'project');
  for (const dir of ['scripts', 'src/lib/guide-topics.mjs', 'src/data', 'src/content/docs/docs']) fs.cpSync(path.join(repo, dir), path.join(project, dir), { recursive: true });
  fs.writeFileSync(path.join(project, 'package.json'), '{"type":"module"}');
  fs.symlinkSync(path.join(repo, 'node_modules'), path.join(project, 'node_modules'), 'dir');
  const run = (...args) => spawnSync(process.execPath, ['scripts/extract.mjs', ...args], { cwd: project, encoding: 'utf8', env: { ...process.env, ZSH_CONFIG_DIR: shell } });
  return { fixture, shell, project, git, run };
}

test('extractor syncs only a clean checkout of a shell release tag', { skip }, () => {
  const { fixture, shell, project, git, run } = createFixture();
  try {
    const sourceFile = path.join(project, 'src/data/source.json');
    fs.unlinkSync(sourceFile);
    const sync = run();
    assert.equal(sync.status, 0, sync.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(sourceFile, 'utf8')), manifest);
    assert.match(manifest.release, /^v\d{4}\.\d{2}\.\d{2}/);

    const refuses = (pattern, ...args) => {
      const before = fs.readFileSync(sourceFile, 'utf8');
      const result = run(...args);
      assert.equal(result.status, 1);
      assert.match(result.stderr, pattern);
      assert.equal(fs.readFileSync(sourceFile, 'utf8'), before);
      return result.stderr;
    };

    fs.appendFileSync(path.join(shell, 'GUIDE.md'), 'Not in a commit.\n');
    refuses(/has changes that are not in a commit/);
    refuses(/has changes that are not in a commit/, '--check');
    git('checkout', '--quiet', '--', 'GUIDE.md');
    fs.writeFileSync(path.join(shell, 'untracked.zsh'), '');
    refuses(/has changes that are not in a commit/);
    fs.unlinkSync(path.join(shell, 'untracked.zsh'));

    // Get started clones the recorded tag, so the check also stops if the tag is missing.
    git('tag', '--delete', manifest.release);
    git('tag', `${manifest.release}-rc.1`);
    refuses(/has no release tag/);
    const missing = refuses(/that tag is missing/, '--check');
    assert.ok(missing.includes(`git clone --branch "${manifest.release}" https://github.com/Thundernirmal/zsh.git`), missing);

    // A different release tag at the commit does not replace the recorded tag.
    git('tag', 'v1999.01.01');
    refuses(/that tag is missing/, '--check');

    git('commit', '--quiet', '--allow-empty', '-m', 'Commit after the release');
    // The recorded tag moved to a different commit.
    git('tag', '--annotate', '-m', 'Moved', manifest.release);
    const moved = git('rev-parse', 'HEAD');
    git('checkout', '--quiet', '--detach', manifest.commit);
    refuses(new RegExp(`that tag is at commit ${moved.slice(0, 8)}`), '--check');
    git('checkout', '--quiet', '--detach', moved);
    git('tag', '--delete', manifest.release);
    assert.match(refuses(/has no release tag/), /gh release view -R Thundernirmal\/zsh/);
    const mismatch = refuses(/The snapshot documents shell release/, '--check');
    assert.ok(mismatch.includes(manifest.release), mismatch);
    assert.ok(mismatch.includes(`git clone --branch "${manifest.release}" https://github.com/Thundernirmal/zsh.git`), mismatch);
    // A different commit can also have different files. The cause stays visible.
    git('rm', '--quiet', '40-fzf.zsh');
    git('commit', '--quiet', '-m', 'Move a source file');
    refuses(/The snapshot documents shell release/, '--check');
  } finally { fs.rmSync(fixture, { recursive: true, force: true }); }
});

test('extractor validates and restores the pinned guide outputs and removes obsolete pages', { skip }, () => {
  const { fixture, project, run } = createFixture();
  try {
    assert.equal(run('--check').status, 0);
    const outside = path.join(fixture, 'outside');
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'keep.md'), 'keep');
    const linked = path.join(project, 'src/content/docs/docs/linked');
    fs.symlinkSync(outside, linked);
    for (const args of [[], ['--check']]) {
      const result = run(...args);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /must not contain symbolic links/);
      assert.equal(fs.readFileSync(path.join(outside, 'keep.md'), 'utf8'), 'keep');
    }
    fs.unlinkSync(linked);
    const missing = ['src/data/docs-links.json', 'src/data/docs-search.json', 'src/content/docs/docs/nix.md'];
    for (const file of missing) fs.unlinkSync(path.join(project, file));
    const obsolete = 'src/content/docs/docs/notes/obsolete.md';
    fs.mkdirSync(path.dirname(path.join(project, obsolete)), { recursive: true });
    fs.writeFileSync(path.join(project, obsolete), '# Obsolete');
    const check = run('--check');
    assert.equal(check.status, 1);
    for (const file of [...missing, obsolete]) assert.ok(check.stderr.includes(file), check.stderr);
    const sync = run();
    assert.equal(sync.status, 0, sync.stderr);
    assert.ok(!fs.existsSync(path.join(project, obsolete)));
    for (const file of missing) assert.equal(fs.readFileSync(path.join(project, file), 'utf8'), fs.readFileSync(path.join(repo, file), 'utf8'));
    assert.equal(run('--check').status, 0);
  } finally { fs.rmSync(fixture, { recursive: true, force: true }); }
});

test('the sync stops if a command has a help option but no help text', { skip }, () => {
  const { fixture, project, run } = createFixture();
  try {
    const extractor = path.join(project, 'scripts/extract.mjs');
    fs.writeFileSync(extractor, fs.readFileSync(extractor, 'utf8').replace("  tips: '_zsh_tips_usage',\n", ''));
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /tips: no help text found/);
  } finally { fs.rmSync(fixture, { recursive: true, force: true }); }
});
