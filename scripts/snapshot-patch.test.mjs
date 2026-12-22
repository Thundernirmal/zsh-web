import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parse } from 'yaml';
import { execFileSync, spawnSync } from 'node:child_process';

const workflow = fs.readFileSync(new URL('../.github/workflows/update-shell.yml', import.meta.url), 'utf8');
const { steps } = parse(workflow).jobs.update;
const exportRun = steps.find((step) => step.id === 'snapshot-patch')?.run;

test('snapshot workflow documents the latest release unless a release tag is given', () => {
  const release = steps.find((step) => step.id === 'release');
  assert.ok(release, 'workflow must select a shell release');
  const checkout = steps.find((step) => step.with?.repository === 'Thundernirmal/zsh');
  assert.equal(checkout.with.ref, 'refs/tags/${{ steps.release.outputs.tag }}');
  assert.equal(checkout.with['fetch-depth'], 0);
  assert.equal(parse(workflow).on.workflow_dispatch.inputs.shell_ref.required, false);

  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-release-check-'));
  try {
    // A gh that records its arguments and gives the result of the --jq filter.
    fs.writeFileSync(path.join(fixture, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$*" > "$GH_LOG"\nprintf "%s\\n" "$GH_TAG"\n', { mode: 0o755 });
    const output = path.join(fixture, 'output');
    const log = path.join(fixture, 'log');
    const select = (SHELL_REF, GH_TAG) => {
      fs.writeFileSync(output, '');
      const result = spawnSync('bash', ['-e', '-c', release.run], {
        encoding: 'utf8',
        env: { ...process.env, PATH: `${fixture}${path.delimiter}${process.env.PATH}`, SHELL_REF, GH_TAG, GH_LOG: log, GITHUB_OUTPUT: output },
      });
      return { ...result, output: fs.readFileSync(output, 'utf8'), args: fs.readFileSync(log, 'utf8') };
    };
    const latest = select('', 'v2026.12.23');
    assert.equal(latest.status, 0, latest.stderr);
    assert.equal(latest.output, 'tag=v2026.12.23\n');
    assert.match(latest.args, /^release view -R Thundernirmal\/zsh /);
    const chosen = select('v2026.12.13', 'v2026.12.13');
    assert.equal(chosen.output, 'tag=v2026.12.13\n');
    assert.match(chosen.args, /^release view v2026\.12\.13 -R /);
    const draft = select('v2027.01.01', '');
    assert.equal(draft.status, 1);
    assert.equal(draft.output, '');
  } finally { fs.rmSync(fixture, { recursive: true, force: true }); }
});

test('snapshot artifact applies changed, new, and deleted guide pages alongside data', () => {
  assert.ok(exportRun, 'workflow must expose its snapshot export commands');
  assert.ok(workflow.includes('path: ${{ runner.temp }}/shell-snapshot.patch'));
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-patch-check-'));
  const git = (...args) => execFileSync('git', args, { cwd: fixture, encoding: 'utf8' });
  const write = (file, content) => {
    const target = path.join(fixture, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };
  try {
    git('init', '--quiet');
    git('config', 'user.email', 'snapshot-test@example.invalid');
    git('config', 'user.name', 'Snapshot regression test');
    write('src/data/source.json', '{"release":"v2026.12.22","commit":"before"}\n');
    write('src/content/docs/docs/index.md', '# Old overview\n');
    write('src/content/docs/docs/obsolete.md', '# Removed topic\n');
    write('README.md', 'Unrelated baseline\n');
    git('add', '.');
    git('commit', '--quiet', '-m', 'Fixture baseline');
    write('src/data/source.json', '{"release":"v2026.12.23","commit":"after"}\n');
    write('src/content/docs/docs/index.md', '# Updated overview\n');
    write('src/content/docs/docs/new-topic.md', '# New topic\n');
    fs.unlinkSync(path.join(fixture, 'src/content/docs/docs/obsolete.md'));
    write('README.md', 'Unrelated change\n');
    execFileSync('bash', ['-e', '-c', exportRun], { cwd: fixture, env: { ...process.env, RUNNER_TEMP: fixture } });
    const patch = path.join(fixture, 'shell-snapshot.patch');
    assert.ok(!fs.readFileSync(patch, 'utf8').includes('diff --git a/README.md'));
    // Restore the receiving checkout, then apply exactly the artifact that CI exports.
    git('reset', '--hard', '--quiet', 'HEAD');
    git('apply', '--check', patch);
    git('apply', patch);
    assert.equal(fs.readFileSync(path.join(fixture, 'src/data/source.json'), 'utf8'), '{"release":"v2026.12.23","commit":"after"}\n');
    assert.equal(fs.readFileSync(path.join(fixture, 'src/content/docs/docs/index.md'), 'utf8'), '# Updated overview\n');
    assert.equal(fs.readFileSync(path.join(fixture, 'src/content/docs/docs/new-topic.md'), 'utf8'), '# New topic\n');
    assert.ok(!fs.existsSync(path.join(fixture, 'src/content/docs/docs/obsolete.md')));
    assert.equal(fs.readFileSync(path.join(fixture, 'README.md'), 'utf8'), 'Unrelated baseline\n');
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
