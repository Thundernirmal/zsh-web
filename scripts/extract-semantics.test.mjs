import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GIT_COMMAND_WORD, aliasExpansion, describeCommandCondition, inferFunctionDependencies, inferTipCategory, parseShellWords, tipExample, validateCommandSemantics } from './extract-semantics.mjs';

const readData = (name) => JSON.parse(fs.readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'));
const commandData = (name) => readData('commands').find((command) => command.name === name);

test('capability requirements preserve all/any semantics without shell expressions', () => {
  assert.equal(describeCommandCondition('if (( $+commands[pacman] && $+commands[checkupdates] && $+commands[fakeroot] )); then'), 'Available when pacman, checkupdates, and fakeroot are installed');
  assert.equal(describeCommandCondition('if (( $+commands[dnf] )); then'), 'Available when dnf is installed');
  assert.equal(describeCommandCondition('if (( $+commands[apt] || $+commands[dnf] )); then'), 'Available when apt or dnf is installed');
  assert.equal(describeCommandCondition('if (( ! $+commands[dnf] )); then'), undefined);
  assert.equal(describeCommandCondition('if (( $+commands[apt] && $+commands[dnf] || $+commands[npm] )); then'), undefined);
});

test('registry tokens preserve quoted syntax, empty values and literal hashes', () => {
  assert.deepEqual(parseShellWords(`register 'upkg-plan' "upkg plan [--only <list>]" '' 'echo # literal' # annotation`), ['register', 'upkg-plan', 'upkg plan [--only <list>]', '', 'echo # literal']);
  assert.throws(() => parseShellWords("register 'unfinished"), /Unterminated/);
});
test('semantic validation rejects the audited contradictory fzf floor', () => {
  assert.throws(() => validateCommandSemantics([{ name: 'fbr', availability: 'fzf 0.52.0+', dependencies: 'git and fzf 0.68.0+' }], '0.68.0'), /fbr availability/);
  assert.doesNotThrow(() => validateCommandSemantics([{ name: 'fbr', availability: 'fzf 0.68.0+', dependencies: 'git and fzf 0.68.0+' }], '0.68.0'));
});

test('tip examples capture the runnable command segment', () => {
  const npkg = { name: 'npkg', type: 'function' };
  assert.deepEqual(tipExample('Run npkg search ripgrep to search nixpkgs', npkg), { example: 'npkg search ripgrep', exampleCopyable: true });
  assert.deepEqual(tipExample('Run npkg remove with no arguments to select', npkg), { example: 'npkg remove', exampleCopyable: true });
  assert.deepEqual(tipExample('Use ztheme show custom to inspect; ztheme use custom applies', { name: 'ztheme', type: 'function' }),
    { example: 'ztheme show custom', exampleCopyable: true });
  assert.deepEqual(tipExample('Run bigfiles [path] [count] to rank files', { name: 'bigfiles', type: 'function' }), { example: 'bigfiles [path] [count]' });
  assert.deepEqual(tipExample('Use NE to hide stderr or NUL to hide all output', { name: 'NE', type: 'global_alias' }), { example: 'NE' });
  assert.equal(tipExample('Run npkgx search to fail', npkg), undefined);
  assert.equal(tipExample('Press Ctrl-R to search history', npkg), undefined);
  assert.equal(tipExample('Run npkg search', undefined), undefined);
});

test('tip examples stop before trailing prose connectives', () => {
  assert.deepEqual(tipExample('Run upkg upgrade --sudo --only=apt after resolving APT refresh errors', { name: 'upkg', type: 'function' }),
    { example: 'upkg upgrade --sudo --only=apt', exampleCopyable: true });
  assert.deepEqual(tipExample('Run zdoctor in an interactive shell for a full report', { name: 'zdoctor', type: 'function' }),
    { example: 'zdoctor', exampleCopyable: true });
});

test('tip examples are copyable only when they are complete invocations', () => {
  const ff = { name: 'ff', type: 'function', command: 'ff [options] <pattern> [path]' };
  for (const text of ['Use ff or ft stderr to diagnose', 'Use ff --no-ignore to broaden a search']) {
    assert.equal(tipExample(text, ff).exampleCopyable, undefined, text);
  }
  assert.equal(tipExample('Run ff main.ts to find it', ff).exampleCopyable, true);
  const ft = { name: 'ft', type: 'function', command: 'ft [options] <pattern> [path]' };
  assert.equal(tipExample('Use ft --fixed-strings to search literal text', ft).exampleCopyable, undefined);
  const extract = { name: 'extract', type: 'function', command: 'extract [--keep] [--destination <dir>] <archive>' };
  assert.equal(tipExample('Use extract --destination DIR link.gz to retain a target', extract).exampleCopyable, undefined);
  assert.equal(tipExample('Run extract --destination out link.gz to retain a target', extract).exampleCopyable, true);
  assert.equal(tipExample('Run extract --keep file.gz to preserve the input', extract).exampleCopyable, true);
  const cgm = { name: 'cgm', type: 'function', command: 'cgm <command> [credential ...]', features: ['set <name>          Store one credential', 'list                List saved names'] };
  assert.equal(tipExample('Run cgm set OPENAI_KEY to store a credential', cgm).exampleCopyable, true);
  assert.equal(tipExample('Run cgm set to store a credential', cgm).exampleCopyable, undefined);
  assert.equal(tipExample('Run cgm list to show saved names', cgm).exampleCopyable, true);
  const npkg = { name: 'npkg', type: 'function', command: 'npkg <command> [args]', features: ['find [--] [query ...] Fuzzy-pick attributes'] };
  assert.equal(tipExample('Use npkg find -- --help to search for the literal --help query', npkg).exampleCopyable, true);
  const fkill = { name: 'fkill', type: 'function', command: 'fkill [--all] [signal]' };
  assert.equal(tipExample('Run fkill TERM to stop selected processes', fkill).exampleCopyable, true);
  const ztheme = { name: 'ztheme', type: 'function', command: 'ztheme <list|current|show|use|reset|export> [theme]' };
  assert.equal(tipExample('Run ztheme current to inspect', ztheme).exampleCopyable, true);
  assert.equal(tipExample('Run ztheme to inspect', ztheme).exampleCopyable, undefined);
});

test('dependency guards are required only when a missing command stops the function', () => {
  const stops = inferFunctionDependencies('if ! command -v jq >/dev/null 2>&1; then\n  print -u2 "jq is required"\n  return 1\nfi');
  assert.deepEqual(stops, { requires: ['jq'], optional: [] });

  const probes = inferFunctionDependencies([
    'if (( check_secrets )); then',
    '  if ! command -v secret-tool >/dev/null 2>&1; then',
    "    _zdoctor_report fail 'secret-tool is not installed'",
    '  elif ! command -v gdbus >/dev/null 2>&1; then',
    "    _zdoctor_report warn 'gdbus is missing'",
    '  fi',
    'fi',
    'return 0',
  ].join('\n'));
  assert.deepEqual(probes, { requires: [], optional: ['secret-tool', 'gdbus'] });
});

test('whence -p probes count as dependency guards like command -v', () => {
  const report = inferFunctionDependencies([
    'if builtin whence -p fzf >/dev/null 2>&1; then',
    "  _zdoctor_report ok 'fzf found'",
    'else',
    "  _zdoctor_report fail 'fzf missing'",
    'fi',
  ].join('\n'));
  assert.deepEqual(report, { requires: [], optional: ['fzf'] });

  const stops = inferFunctionDependencies('if ! whence -p jq >/dev/null 2>&1; then\n  print -u2 "jq is required"\n  return 1\nfi');
  assert.deepEqual(stops, { requires: ['jq'], optional: [] });
});

test('first-available loops list every alternative as optional', () => {
  const body = "for sevenzip in 7z 7zz 7za ''; do\n  [[ -z $sevenzip ]] && break\n  command -v $sevenzip >/dev/null 2>&1 && break\ndone";
  assert.deepEqual(inferFunctionDependencies(body), { requires: [], optional: ['7z', '7zz', '7za'] });
  const inventory = 'for tool in lsd bat; do\n  if command -v $tool >/dev/null 2>&1; then report ok; fi\ndone';
  assert.deepEqual(inferFunctionDependencies(inventory), { requires: [], optional: [] });
});

test('git command word ignores .git directory paths', () => {
  const git = new RegExp(GIT_COMMAND_WORD);
  for (const text of ['run git status', 'gitcount shows totals', 'git']) assert.equal(git.test(text), true, text);
  for (const text of ['search .git and ignored files', 'gitignore', 'legit']) assert.equal(git.test(text), false, text);
});

test('named-workspace tips are filed under navigation, like the zwork command', () => {
  assert.equal(inferTipCategory('Use zwork save app in a project, then zwork go app from anywhere'), 'navigation');
  assert.equal(inferTipCategory('Run zwork --pick app to filter workspaces, then Ctrl+U to see them all'), 'navigation');
  assert.equal(inferTipCategory('Use --help with any helper to see its usage'), 'utility');
});

test('global aliases and their tips give the setting that starts them', () => {
  const setting = 'Off by default. Set ZSH_GLOBAL_ALIASES=1 before you load init.zsh.';
  const availability = Object.fromEntries(readData('commands')
    .filter((command) => command.type === 'global_alias')
    .map((command) => [command.name, command.availability]));
  assert.deepEqual(availability, {
    G: `${setting} The tool grep must also be installed.`,
    H: `${setting} The tool head must also be installed.`,
    L: `${setting} The tool less must also be installed.`,
    NE: setting,
    NUL: setting,
    T: `${setting} The tool tail must also be installed.`,
    W: `${setting} The tool wc must also be installed.`,
  });
  const tips = readData('tips').filter((tip) => /\bNUL\b|\bG, L\b|global alias/.test(tip.text));
  assert.deepEqual(tips.map((tip) => tip.availability), [setting, setting, setting]);
});

test('peek names the viewers that it uses', () => {
  assert.equal(commandData('peek').availability, 'Available when bat, batcat or sed is installed');
});

test('an alias of a private function shows the command that the function runs', () => {
  assert.equal(commandData('bcat').command, 'bat --style=numbers --paging=never');
  const source = [
    '  typeset -g _VIEWER=less',
    '  _zsh_view() {',
    '    if [[ $1 == -e ]]; then',
    '      command cat "$@"',
    '    fi',
    '    command "$_VIEWER" --quiet "$@"',
    '  }',
  ].join('\n');
  assert.equal(aliasExpansion('_zsh_view', source), 'less --quiet');
  assert.equal(aliasExpansion('cd ..', source), 'cd ..');
  assert.throws(() => aliasExpansion('_zsh_other', source), /private function _zsh_other/);
});
