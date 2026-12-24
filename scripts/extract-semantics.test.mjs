import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GIT_COMMAND_WORD, acceptsHelp, aliasExpansion, commandSlug, describeCommandCondition, inferFunctionDependencies, inferTipCategory, needsInteractiveTerminal, parseHelpText, parseShellWords, printsHelpText, tipExample, validateCommandSemantics } from './extract-semantics.mjs';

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

test('help text gives subcommands, options and notes without a lost line', () => {
  const help = parseHelpText([
    "  if (( $# == 0 )); then",
    "    print 'Before the help text'",
    '  fi',
    "  print 'Usage: demo [--pick] <name>'",
    "  print 'Find an item. The search ignores letter case.'",
    "  print ''",
    "  print 'Commands:'",
    "  print '  list         Show the items (default)'",
    "  print -r -- '  save NAME    Save an item'",
    '  print',
    "  print 'Flags:'",
    "  print '  -k, --keep <dir>  Keep the item'",
    "  print ''",
    "  print 'Options:'",
    "  print '  --pick       Select an item and open it'",
    "  print -r -- '               in $VISUAL or $EDITOR'",
    "  print '  --           End the options'",
    "  print ''",
    "  print 'demo examines these items:'",
    "  print '  - The names'",
    "  print '  - The paths of'",
    "  print '    all items'",
    "  print ''",
    "  print 'Notes:'",
    "  print '  - It writes no files'",
    "  print ''",
    "  print 'The exit status is 1'",
    "  print 'if there is no match.'",
    '  return 0',
    "  print 'After the help text'",
  ].join('\n'));
  assert.deepEqual(help, {
    commands: ['list         Show the items (default)', 'save NAME    Save an item'],
    options: ['--pick       Select an item and open it in $VISUAL or $EDITOR', '--           End the options', '-k, --keep <dir>  Keep the item'],
    examples: [],
    notes: [
      'It writes no files',
      'demo examines these items: The names; The paths of all items',
      'The search ignores letter case.',
      'The exit status is 1 if there is no match.',
    ],
  });
  assert.deepEqual(parseHelpText("print 'No help text'"), { commands: [], options: [], examples: [], notes: [] });
});

test('help text without titles gives subcommands and options, and keeps a summary that the next sentence needs', () => {
  const help = parseHelpText([
    "print 'Usage: demo [--all]'",
    "print 'Show a file with bat.'",
    "print 'If these tools are not installed, demo uses sed.'",
    "print ''",
    "print '  demo           Show one item'",
    "print '  demo --all     Show all items,'",
    "print '                 one on each line'",
    "print '  -h, --help     Show this help text'",
  ].join('\n'));
  assert.deepEqual(help, {
    commands: ['demo           Show one item', 'demo --all     Show all items, one on each line'],
    options: ['-h, --help     Show this help text'],
    examples: [],
    notes: ['Show a file with bat. If these tools are not installed, demo uses sed.'],
  });
});

test('a help option and its text are found in the code of a function', () => {
  const inline = "  case ${1:-} in\n    -h|--help)\n      print 'Usage: demo <file>'\n      return 0\n      ;;";
  assert.ok(acceptsHelp(inline) && printsHelpText(inline));
  assert.ok(acceptsHelp('    help|-h|--help)\n      _demo_usage'));
  assert.ok(!printsHelpText('    -h|--help)\n      _demo_usage'));
  // A message on standard error is not the help text.
  assert.ok(!printsHelpText("  print -u2 -r -- 'Usage: demo <file>'"));
});

test('the data has the facts of help text that is in the command itself', () => {
  const facts = {
    bigfiles: /default path is the current directory\. The default count is 20/, dusage: /default count is 20/,
    headers: /ZSH_HTTP_CONNECT_TIMEOUT and ZSH_HTTP_MAX_TIME/, weather: /ZSH_HTTP_MAX_TIME/, myip: /ZSH_HTTP_MAX_TIME/,
    ports: /A number shows only that port/, fbr: /\* shows the current branch\. \[WT\]/, path: /An empty entry stays/,
    peek: /bat or batcat\. If these tools are not installed, peek uses sed/, gitcount: /do not include merge commits/,
    fanprofile: /does not change the profile/,
  };
  for (const [name, fact] of Object.entries(facts)) assert.match((commandData(name).notes ?? []).join('\n'), fact, name);
  assert.deepEqual(commandData('tips').features.map((feature) => feature.split(/\s{2,}/)[0]), ['tips', 'tips --all', 'tips <query>']);
});

test('a command that needs a terminal has this fact in both forms of its message', () => {
  assert.ok(needsInteractiveTerminal("print -u2 'demo: an interactive terminal is required'"));
  assert.ok(needsInteractiveTerminal("print -u2 'demo requires an interactive terminal'"));
  assert.ok(!needsInteractiveTerminal('[ -t 1 ] && print demo'));
  for (const name of ['fkill', 'fbr']) assert.equal(commandData(name).interactive, true, name);
});

test('each command with options in its help text lists them one time', () => {
  const options = (name) => (commandData(name).notes ?? [])
    .filter((note) => note.startsWith('Flag: '))
    .map((note) => note.slice(6).split(/\s{2,}/)[0]);
  assert.deepEqual(options('ff'), ['--hidden', '--no-hidden', '--no-ignore', '--follow', '--no-follow', '--pick', '-h, --help', '--']);
  assert.deepEqual(options('ft'), ['--hidden', '--no-ignore', '--follow', '-F, --fixed-strings', '-i, --ignore-case', '-w, --word-regexp', '--pick', '-h, --help', '--']);
  assert.deepEqual(options('extract'), ['-k, --keep, --keep-input', '-C, --destination, --dest <dir>', '-h, --help', '--']);
  assert.deepEqual(options('fkill'), ['-a, --all', '-h, --help']);
  assert.deepEqual(options('zdoctor'), ['--network', '--secrets', '-h, --help']);
  assert.deepEqual(options('zmachine'), ['-h, --help']);
  assert.deepEqual(options('zhelp'), ['--all', '--plain', '-h, --help']);
  assert.ok(commandData('ft').notes.some((note) => note.endsWith('open the file at that line in $VISUAL or $EDITOR')));
  const subcommands = (name) => commandData(name).features.map((feature) => feature.split(/\s{2,}/)[0]);
  assert.deepEqual(subcommands('zwork'), ['list', '--pick [query ...]', 'go NAME', 'path NAME', 'run NAME COMMAND [ARG...]', 'save NAME', 'check', '-h, --help']);
  assert.deepEqual(subcommands('zmachine'), ['show', 'snapshot', 'compare FILE']);
});

test('the names of subcommands that only the Guide gives are in the data', () => {
  const aliases = (commandData('npkg').features ?? []).map((feature) => feature.split(/\s{2,}/)).filter(([, text]) => text.startsWith('Alias for '));
  assert.deepEqual(Object.fromEntries(aliases.map(([name, text]) => [name.split(' ')[0], text.slice(10)])), {
    install: 'add', i: 'add', pick: 'find', fzf: 'find', s: 'search', ls: 'list', rm: 'remove', uninstall: 'remove', delete: 'remove',
    check: 'outdated', diff: 'outdated', up: 'upgrade', update: 'upgrade',
  });
  assert.deepEqual(commandData('npkg-remove').aliases, ['npkg rm', 'npkg uninstall', 'npkg delete']);
  // The help text of upkg gives each name, so none is there two times.
  const upkg = commandData('upkg').features.map((feature) => feature.split(/\s+/)[0]);
  assert.equal(new Set(upkg).size, upkg.length);
});

test('each command has a readable slug', () => {
  assert.equal(commandSlug('cgm-check'), 'cgm-check');
  assert.equal(commandSlug('G'), 'g');
  assert.throws(() => commandSlug('@'), /no slug/);
  const commands = readData('commands');
  const slugs = Object.fromEntries(commands.map((command) => [command.name, command.id.replace(/^command-/, '')]));
  assert.deepEqual([slugs['..'], slugs['...'], slugs['....'], slugs['-']], ['dot-dot', 'dot-dot-dot', 'dot-dot-dot-dot', 'dash']);
  assert.equal(new Set(Object.values(slugs)).size, commands.length);
});
