import fs from 'node:fs';
import { GIT_COMMAND_WORD, GLOBAL_ALIAS_AVAILABILITY, acceptsHelp, aliasExpansion, commandSlug, describeCommandCondition, globalAliasAvailability, inferFunctionDependencies, inferTipCategory, needsInteractiveTerminal, parseHelpText, parseShellWords, printsHelpText, tipExample, validateCommandSemantics } from './extract-semantics.mjs';
import { generateGuideDocs, guideSearchIndex } from './docs-guide.mjs';
import { registryMetadata } from './registry-metadata.mjs';
import { generatedDocsFiles } from './generated-docs.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.env.ZSH_CONFIG_DIR && !process.env.HOME) {
  throw new Error('HOME is not set and ZSH_CONFIG_DIR is not configured. Set ZSH_CONFIG_DIR to your zsh config directory.');
}
const ZSH_DIR = process.env.ZSH_CONFIG_DIR
  ? path.resolve(process.env.ZSH_CONFIG_DIR)
  : path.join(process.env.HOME, '.config', 'zsh');
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(SCRIPT_DIR, '..', 'src', 'data');

const GUIDE_SOURCE = 'GUIDE.md';
const ALIASES_SOURCE = '20-aliases.zsh';
const FZF_SOURCE = '40-fzf.zsh';
const ZOXIDE_SOURCE = '30-zoxide.zsh';
// Loader files sourced eagerly by init.zsh; each delegates to a lazily loaded
// catalogue under lib/. The catalogues hold the real registrations/bodies.
const FUNCTIONS_LOADER_SOURCE = '60-functions.zsh';
const HELP_LOADER_SOURCE = '65-help.zsh';
const TIPS_LOADER_SOURCE = '80-tips.zsh';

const FUNCTIONS_SOURCE = 'lib/functions-catalogue.zsh';
const CGM_SOURCE = '62-cgm.zsh';
const HELP_SOURCE = 'lib/command-registry.zsh';
const GLOBALS_SOURCE = '70-globals.zsh';
const TIPS_SOURCE = 'lib/tips-catalogue.zsh';
const AUTOLOAD_FUNCTIONS_DIR = 'functions';
const FUNCTION_SOURCES = [
  FUNCTIONS_SOURCE, CGM_SOURCE, 'lib/help-catalogue.zsh', TIPS_SOURCE,
  ...['common', 'files', 'system', 'git', 'upkg', 'upkg-backends', 'nix'].map((domain) => `lib/functions-${domain}.zsh`),
];
const SOURCE_FILES = [
  GUIDE_SOURCE,
  HELP_SOURCE,
  ALIASES_SOURCE,
  FZF_SOURCE,
  ZOXIDE_SOURCE,
  FUNCTIONS_LOADER_SOURCE,
  HELP_LOADER_SOURCE,
  TIPS_LOADER_SOURCE,
  ...FUNCTION_SOURCES,
  GLOBALS_SOURCE,
];
const CHECK_ONLY = process.argv.includes('--check');
const unknownArguments = process.argv.slice(2).filter((argument) => argument !== '--check');

if (unknownArguments.length > 0) {
  throw new Error(`Unknown extractor argument${unknownArguments.length === 1 ? '' : 's'}: ${unknownArguments.join(', ')}`);
}

const REPOSITORY = 'https://github.com/Thundernirmal/zsh';
const RELEASE_TAG = /^v\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/;

function stop(message) {
  console.error(`[extract] ${message}`);
  process.exit(1);
}

function git(...args) {
  return execFileSync('git', ['-C', ZSH_DIR, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function cloneSteps(tag, script) {
  return [
    '  src=$(mktemp -d)',
    `  git clone --branch "${tag}" ${REPOSITORY}.git "$src/zsh"`,
    `  ZSH_CONFIG_DIR="$src/zsh" npm run ${script}`,
  ].join('\n');
}

// The site documents a release of the shell repository, not a commit of its
// branch. Check this first: a source at a different commit can also have
// different files, and the errors about these files do not show the cause.
function readSourceRevision() {
  let commit;
  try {
    commit = git('rev-parse', 'HEAD');
  } catch {
    stop(`${ZSH_DIR} is not a Git checkout. Set ZSH_CONFIG_DIR to a clean clone of a shell release tag.`);
  }

  const pinnedFile = path.join(DATA_DIR, 'source.json');
  const pinned = CHECK_ONLY && fs.existsSync(pinnedFile) ? JSON.parse(fs.readFileSync(pinnedFile, 'utf8')) : undefined;
  if (pinned && pinned.commit !== commit) {
    stop(
      `The snapshot documents shell release ${pinned.release} (commit ${pinned.commit.slice(0, 8)}), but ${ZSH_DIR} is at commit ${commit.slice(0, 8)}.\n`
      + `Clone the release, then check again:\n${cloneSteps(pinned.release, 'sync:check')}`,
    );
  }

  if (git('status', '--porcelain')) {
    stop(`${ZSH_DIR} has changes that are not in a commit. Use a clean clone of a shell release tag.`);
  }

  const releases = git('tag', '--points-at', 'HEAD', '--sort=-version:refname').split('\n').filter((tag) => RELEASE_TAG.test(tag));
  // The installation instructions clone the recorded tag. If the tag is not at the
  // recorded commit, a user gets different files, or the clone fails.
  if (pinned && !releases.includes(pinned.release)) {
    let tagged;
    try {
      tagged = git('rev-parse', '--verify', '--quiet', `refs/tags/${pinned.release}^{commit}`);
    } catch {
      tagged = undefined;
    }
    stop(
      `The snapshot documents shell release ${pinned.release} (commit ${commit.slice(0, 8)}), but in ${ZSH_DIR} that tag `
      + `${tagged ? `is at commit ${tagged.slice(0, 8)}` : 'is missing'}.\n`
      + 'If the tag is correct on GitHub, get the tags or clone the release, then check again:\n'
      + `${cloneSteps(pinned.release, 'sync:check')}\n`
      + 'If the tag moved or is not on GitHub, sync again from the latest release.',
    );
  }
  const release = pinned?.release ?? releases[0];
  if (!release) {
    stop(
      `Commit ${commit.slice(0, 8)} in ${ZSH_DIR} has no release tag. The site documents only a shell release.\n`
      + 'Clone the latest release, then sync again:\n'
      + `  tag=$(gh release view -R Thundernirmal/zsh --json tagName --jq .tagName)\n${cloneSteps('$tag', 'sync')}`,
    );
  }

  return { repository: REPOSITORY, release, commit, sourceDate: git('show', '-s', '--format=%cI', 'HEAD') };
}

const SOURCE_REVISION = readSourceRevision();

// Single authoritative floor for every fuzzy picker: 40-fzf.zsh hard-blocks
// older builds, so availability text must quote the same version it enforces.
function extractFzfMinVersion() {
  const source = readSource(FZF_SOURCE);
  const match = source.match(/typeset\s+-gr\s+_FZF_MIN_VERSION='([0-9]+\.[0-9]+\.[0-9]+)'/);

  if (!match) {
    throw new Error(`${FZF_SOURCE}: could not read the _FZF_MIN_VERSION declaration`);
  }

  return match[1];
}

const FZF_MIN_VERSION = extractFzfMinVersion();
const FZF_MIN_LABEL = `fzf ${FZF_MIN_VERSION}+`;

const HELP_CHECK_AVAILABILITY = {
  zoxide: 'Available when zoxide is installed',
  'zoxide-fzf': `Available when zoxide is installed and ${FZF_MIN_LABEL} is ready`,
  peek: 'Available when bat, batcat or sed is installed',
  disk: 'Available when GNU find and du are installed',
  'file-search': 'Available when fd, fdfind, or GNU find is installed',
  'text-search': 'Available when ripgrep or grep is installed',
  git: 'Available when git is installed',
  'git-fzf': `Available when git is installed and ${FZF_MIN_LABEL} is ready`,
  curl: 'Available when curl is installed',
  'process-fzf': `Available when ps is installed and ${FZF_MIN_LABEL} is ready`,
  'fan-profile': 'Available on a supported Linux laptop profile interface',
  ss: 'Available when ss is installed',
  'secret-health': 'Available when secret-tool, gdbus and a Secret Service provider are available',
  'secret-tool': 'Available when secret-tool and a Secret Service provider are available',
  'package-manager': 'Available when at least one supported package manager is installed',
  nix: 'Available when nix is installed',
  grep: 'Available when grep is installed',
  less: 'Available when less is installed',
  wc: 'Available when wc is installed',
  head: 'Available when head is installed',
  tail: 'Available when tail is installed',
};

// The function that prints the help text of a command, if the command does not
// print it itself.
const FUNCTION_DOC_HELPERS = {
  upkg: '_upkg_usage',
  npkg: '_npkg_usage',
  cgm: '_cgm_usage',
  ztheme: '_ztheme_usage',
  zhelp: '_zsh_help_usage',
  ff: '_ff_usage',
  ft: '_ft_usage',
  extract: '_extract_usage',
  fkill: '_fkill_usage',
  zdoctor: '_zdoctor_usage',
  zmachine: '_zmachine_usage',
  tips: '_zsh_tips_usage',
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sourcePath(fileName) {
  return path.join(ZSH_DIR, fileName);
}

function readSource(fileName) {
  return fs.readFileSync(sourcePath(fileName), 'utf8');
}

function getMissingSourceFiles() {
  return SOURCE_FILES.filter((fileName) => !fs.existsSync(sourcePath(fileName)));
}

function ensureSourceFilesAvailable() {
  const missingFiles = getMissingSourceFiles();

  if (missingFiles.length === 0) {
    return;
  }

  const missingPaths = missingFiles.map((fileName) => sourcePath(fileName)).join(', ');
  throw new Error(`Zsh source files not found: ${missingPaths}`);
}

function serializeJson(data) {
  return `${JSON.stringify(data, null, 2)}\n`;
}

function hashString(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function writeGeneratedFile(filePath, contents) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, contents);
  fs.renameSync(tmpPath, filePath);
}

function isCurrentFile(filePath, contents) {
  return fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === contents;
}

function rewriteGuideLinks(guide, repository, commit) {
  return guide.replace(/\]\(\.\/([^\s)#?]+)([^)]*)\)/g, `](${repository}/blob/${commit}/$1$2)`);
}

function dedupeBy(records, getKey) {
  const seen = new Set();

  return records.filter((record) => {
    const key = getKey(record);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function trimList(values) {
  return values.filter(Boolean).map((value) => value.trim()).filter(Boolean);
}

function uniqueList(values) {
  return Array.from(new Set(trimList(values)));
}

function maybeList(values) {
  const items = uniqueList(values);
  return items.length > 0 ? items : undefined;
}

function normalizeCategory(category) {
  return category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function extractHelpCatalogue() {
  const records = [];

  for (const [index, rawLine] of readSource(HELP_SOURCE).split('\n').entries()) {
    const line = rawLine.trim();

    if (!line.startsWith('_zsh_help_register ')) {
      continue;
    }

    const words = parseShellWords(line);

    if (words.length !== 9) {
      throw new Error(`${HELP_SOURCE}:${index + 1}: expected 8 catalogue fields, found ${words.length - 1}`);
    }

    const [, name, category, summary, usage, example, dependencies, kind, check] = words;

    if (kind !== 'alias' && kind !== 'function' && kind !== 'action') {
      throw new Error(`${HELP_SOURCE}:${index + 1}: unsupported command kind ${kind}`);
    }

    if (check !== 'none' && !HELP_CHECK_AVAILABILITY[check]) {
      throw new Error(`${HELP_SOURCE}:${index + 1}: unsupported availability check ${check}`);
    }

    records.push({
      name,
      category: normalizeCategory(category),
      description: summary,
      usage,
      example,
      dependencies,
      kind,
      check,
    });
  }

  if (records.length === 0) {
    throw new Error(`${HELP_SOURCE}: no _zsh_help_register records found`);
  }

  const uniqueRecords = dedupeBy(records, (record) => record.name);
  if (uniqueRecords.length !== records.length) {
    throw new Error(`${HELP_SOURCE}: duplicate command catalogue entries found`);
  }

  return records;
}

function validateGuideCoverage(catalogue) {
  const guide = readSource(GUIDE_SOURCE);
  const missing = catalogue
    .map((record) => record.kind === 'action' ? record.example.split(/\s+/).slice(0, 2).join(' ') : record.name)
    .filter((name) => {
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return !new RegExp('`' + escapedName + '(?:`|\\s)').test(guide);
    });

  if (missing.length > 0) {
    throw new Error(`${GUIDE_SOURCE}: missing command documentation for ${missing.join(', ')}`);
  }
}

function conditionHasCommand(condition, command) {
  return condition.includes(`command -v ${command}`) || condition.includes(`$+commands[${command}]`);
}

function conditionHasFunction(condition, functionName) {
  return condition.includes(`$+functions[${functionName}]`);
}

function conditionHasFzfReadyState(condition) {
  return condition.includes('_FZF_STATE') && /==\s*ready/.test(condition);
}

function conditionRequiresFzf(condition) {
  return conditionHasCommand(condition, 'fzf') || conditionHasFzfReadyState(condition);
}

function packageManagersInCondition(condition) {
  return ['paru', 'pacman', 'apt', 'dnf', 'brew', 'flatpak', 'nix', 'npm']
    .filter((manager) => conditionHasCommand(condition, manager));
}

function isPackageManagerCondition(condition) {
  return packageManagersInCondition(condition).length > 1;
}

function formatList(values) {
  if (values.length < 2) {
    return values[0] ?? '';
  }

  return `${values.slice(0, -1).join(', ')}, or ${values.at(-1)}`;
}

function describeCondition(condition) {
  if (!condition) {
    return undefined;
  }

  if (condition.includes('/sys/firmware/acpi/platform_profile') || condition.includes('fan_boost_mode')) {
    return 'Available on a supported Linux laptop profile interface';
  }

  if (conditionHasFunction(condition, 'cgm')) {
    return 'Available when cgm is loaded through secret-tool';
  }

  if (isPackageManagerCondition(condition)) {
    const managers = packageManagersInCondition(condition);
    return `Available when ${formatList(managers)} is installed`;
  }

  if (conditionHasCommand(condition, 'nix') && conditionHasCommand(condition, 'jq') && conditionRequiresFzf(condition)) {
    return conditionHasFzfReadyState(condition)
      ? 'Available when nix and jq are installed and fzf is ready'
      : 'Available when nix, jq, and fzf are installed';
  }

  if (conditionHasCommand(condition, 'nix') && conditionHasCommand(condition, 'jq')) {
    return 'Available when nix and jq are installed';
  }

  if (conditionHasCommand(condition, 'nix')) {
    return 'Available when nix is installed';
  }

  if (conditionHasCommand(condition, 'zoxide') && conditionRequiresFzf(condition)) {
    return conditionHasFzfReadyState(condition)
      ? 'Available when zoxide is installed and fzf is ready'
      : 'Available when zoxide and fzf are installed';
  }

  if (conditionHasCommand(condition, 'zoxide')) {
    return 'Available when zoxide is installed';
  }

  if (conditionHasFzfReadyState(condition) && condition.includes('interactive')) {
    return 'Available when fzf is ready in an interactive shell';
  }

  if (conditionHasFzfReadyState(condition)) {
    return 'Available when fzf is ready';
  }

  if (conditionHasCommand(condition, 'fzf') && condition.includes('interactive')) {
    return 'Available when fzf is installed in an interactive shell';
  }

  if (/\$\{\+\s*galiases\[[A-Za-z]+\]\s*\}/.test(condition)) {
    return GLOBAL_ALIAS_AVAILABILITY;
  }

  if (condition.includes('alias lt')) {
    return 'Available when the lt alias is available';
  }

  return describeCommandCondition(condition) ?? 'Conditional on shell configuration';
}

function inferTipSource(condition, text) {
  const lowerText = text.toLowerCase();

  if (conditionHasFunction(condition, 'cgm') || lowerText.includes('cgm ')) return 'cgm';
  if (isPackageManagerCondition(condition) || lowerText.includes('upkg')) return 'upkg';
  if (conditionHasCommand(condition, 'nix') || lowerText.includes('npkg')) return 'npkg';
  if (conditionHasCommand(condition, 'zoxide')) return 'zoxide';
  if (conditionRequiresFzf(condition)) return 'fzf';
  if (condition.includes('alias lt')) return 'navigation';
  if (lowerText.includes('zhelp')) return 'help';
  if (/\b(?:g, l, or w|ne\b|nul\b)/.test(lowerText)) return 'globals';
  if (new RegExp(String.raw`${GIT_COMMAND_WORD}|\bglog\b|\bgpr\b|\bgun\b|\bcroot\b`).test(lowerText)) return 'git';
  if (lowerText.includes('fanprofile')) return 'system';

  return 'core';
}

function extractFunctionDefinitions(content) {
  const lines = content.split('\n');
  const definitions = [];
  const conditionStack = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();

    if (trimmed.startsWith('#')) {
      continue;
    }

    if (trimmed.startsWith('if ')) {
      conditionStack.push(trimmed);
      continue;
    }

    if (trimmed === 'fi') {
      conditionStack.pop();
      continue;
    }

    const match = trimmed.match(/^(?:function\s+)?([A-Za-z0-9_-]+)(?:\(\))?\s*\{(.*)$/);

    if (!match) {
      continue;
    }

    const name = match[1];
    const inlineBody = match[2].trim();
    let depth = (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
    const bodyLines = [];
    let cursor = index + 1;

    if (inlineBody) {
      const body = inlineBody.endsWith('}') ? inlineBody.slice(0, -1).trim() : inlineBody;
      if (body) {
        bodyLines.push(body);
      }
    }

    while (cursor < lines.length && depth > 0) {
      const bodyLine = lines[cursor];
      depth += (bodyLine.match(/\{/g) ?? []).length - (bodyLine.match(/\}/g) ?? []).length;

      if (depth > 0) {
        bodyLines.push(bodyLine);
      }

      cursor += 1;
    }

    definitions.push({
      name,
      body: bodyLines.join('\n'),
      condition: conditionStack.at(-1) ?? '',
    });

    index = cursor - 1;
  }

  return definitions;
}

// The Guide gives the short names of subcommands, for example `npkg remove` / `rm`,
// and the help text does not give all of them. The code must accept each name.
function guideSubcommandAliases(name, body) {
  const aliases = [];
  for (const [, subcommand, others] of readSource(GUIDE_SOURCE).matchAll(new RegExp(`^\\| \`${name} ([a-z]+)[^\`]*\`((?: / \`[a-z]+\`)+) \\|`, 'gm'))) {
    const words = [...others.matchAll(/`([a-z]+)`/g)].map((match) => match[1]);
    const accepted = [...body.matchAll(/^\s*([a-z]+(?:\|[a-z]+)+)\)/gm)].map((match) => match[1].split('|'));
    if (!accepted.some((arm) => [subcommand, ...words].every((word) => arm.includes(word)))) {
      throw new Error(`${GUIDE_SOURCE}: the code of ${name} does not accept ${words.join(', ')} for ${subcommand}`);
    }
    aliases.push(...words.map((alias) => ({ alias, subcommand })));
  }
  return aliases;
}

function extractFunctionDocumentation(name, definition, docIndex) {
  const helperName = FUNCTION_DOC_HELPERS[name];
  const helper = helperName ? docIndex.get(helperName) : undefined;
  // The help text is frequently in the command itself.
  const helpBody = helper?.body ?? definition.body;
  // A command with a help option and no help text here would lose its facts without a message.
  if (acceptsHelp(definition.body) && !printsHelpText(helpBody)) {
    throw new Error(`${name}: no help text found. If a different function prints it, add that function to FUNCTION_DOC_HELPERS`);
  }
  const help = parseHelpText(helpBody);
  if (helperName && help.commands.length + help.options.length === 0) {
    throw new Error(`${name}: no commands or options found in the help text of ${helperName}`);
  }
  const inspectedBody = [definition.body, helper?.body].filter(Boolean).join('\n');
  const dependencies = inferFunctionDependencies(inspectedBody);
  const subcommands = new Set(help.commands.map((entry) => entry.split(/\s+/)[0]));
  const aliases = help.commands.length > 0 ? guideSubcommandAliases(name, definition.body) : [];
  const notes = [...help.options.map((entry) => `Flag: ${entry}`), ...help.notes];

  if (name === 'gitcount') {
    notes.push('Alias gcount points to gitcount for compatibility');
  }

  return {
    examples: maybeList(help.examples),
    features: maybeList([
      ...help.commands,
      ...aliases.filter(({ alias }) => !subcommands.has(alias)).map(({ alias, subcommand }) => `${alias.padEnd(20)} Alias for ${subcommand}`),
    ]),
    aliases,
    notes: maybeList(notes),
    requires: maybeList(dependencies.requires),
    optional: maybeList(dependencies.optional),
    interactive: needsInteractiveTerminal(inspectedBody) || undefined,
    // References to UI helpers describe rendering, not a selectable mode: the
    // command styles output in rich terminals and degrades to plain otherwise.
    terminalAdaptive:
      (inspectedBody.includes('_ui_plain_mode') || inspectedBody.includes('_ui_title_line')) ||
      undefined,
  };
}

function extractAliases() {
  const aliases = [];
  const source = readSource(ALIASES_SOURCE);

  for (const rawLine of source.split('\n')) {
    const line = rawLine.trim();
    const match = line.match(/^alias(?:\s+--)?\s+([^=]+)=(['"])(.*)\2$/);

    if (!match) {
      continue;
    }

    aliases.push({
      name: match[1].trim(),
      command: aliasExpansion(match[3], source),
      type: 'alias',
      source: ALIASES_SOURCE,
    });
  }

  // Keep first definition when aliases are redefined conditionally (ls/ll/la fallback chain)
  return dedupeBy(aliases, (alias) => alias.name);
}

function extractGlobals() {
  const globals = [];

  for (const rawLine of readSource(GLOBALS_SOURCE).split('\n')) {
    const line = rawLine.trim();
    const match = line.match(/^alias\s+-g\s+([^=]+)=(['"])(.*)\2$/);

    if (!match) {
      continue;
    }

    globals.push({
      name: match[1].trim(),
      command: match[3],
      type: 'global_alias',
      source: GLOBALS_SOURCE,
    });
  }

  return dedupeBy(globals, (globalAlias) => globalAlias.name);
}

function extractFunctions() {
  const functions = [];

  for (const source of FUNCTION_SOURCES) {
    const content = readSource(source);
    const definitions = extractFunctionDefinitions(content);
    const docIndex = new Map(definitions.map((definition) => [definition.name, definition]));

    for (const definition of definitions) {
      if (definition.name.startsWith('_')) {
        continue;
      }

      functions.push({
        name: definition.name,
        type: 'function',
        source,
        docs: extractFunctionDocumentation(definition.name, definition, docIndex),
      });
    }
  }

  for (const name of extractAutoloadNames()) {
    const source = path.join(AUTOLOAD_FUNCTIONS_DIR, name);
    const filePath = sourcePath(source);

    if (!fs.existsSync(filePath)) {
      throw new Error(`Autoloaded Zsh function not found: ${filePath}`);
    }

    if (name.startsWith('_')) {
      continue;
    }

    const definitions = extractFunctionDefinitions(readSource(source));
    const docIndex = new Map(definitions.map((definition) => [definition.name, definition]));
    const definition = docIndex.get(name);

    if (!definition) {
      throw new Error(`${source}: no function definition found for ${name}`);
    }

    functions.push({
      name,
      type: 'function',
      source,
      docs: extractFunctionDocumentation(name, definition, docIndex),
    });
  }

  return dedupeBy(functions, (command) => command.name);
}

function extractAutoloadNames() {
  const names = [];
  const declarationSources = [
    // Autoload declarations live in the eager loader files; catalogue bodies
    // may also declare their own helpers.
    FUNCTIONS_LOADER_SOURCE,
    ...FUNCTION_SOURCES,
  ];

  for (const source of declarationSources) {
    for (const rawLine of readSource(source).split('\n')) {
      const match = rawLine.match(/^(?:\s*|.*\|\|\s*)autoload\s+(.+)$/);

      if (!match) {
        continue;
      }

      names.push(...parseShellWords(match[1]).filter((word) => !word.startsWith('-')));
    }
  }

  return uniqueList(names);
}

function getImplementations() {
  const implementations = [
    ...extractAliases(),
    ...extractGlobals(),
    ...extractFunctions(),
    { name: 'z', type: 'function', source: ZOXIDE_SOURCE },
    { name: 'zi', type: 'function', source: ZOXIDE_SOURCE },
  ];
  const byName = new Map();

  for (const implementation of implementations) {
    if (byName.has(implementation.name)) {
      throw new Error(`Multiple implementations found for command ${implementation.name}`);
    }
    byName.set(implementation.name, implementation);
  }

  return byName;
}

function buildCommands(catalogue) {
  const implementations = getImplementations();
  const catalogueNames = new Set(catalogue.map((record) => record.name));
  const undocumented = [...implementations.keys()].filter((name) => !catalogueNames.has(name));

  if (undocumented.length > 0) {
    throw new Error(`${HELP_SOURCE}: missing catalogue entries for ${undocumented.join(', ')}`);
  }

  return catalogue.map((help) => {
    // Actions document one subcommand of a parent function; the shell itself
    // resolves them through the first word of their example (65-help.zsh).
    if (help.kind === 'action') {
      const parentName = help.example.split(/\s+/)[0];
      const parent = implementations.get(parentName);

      if (!parent || parent.type !== 'function') {
        throw new Error(
          `${HELP_SOURCE}: action ${help.name} needs a parent function, found ${parent?.type ?? 'nothing'} for ${parentName}`,
        );
      }

      return {
        name: help.name,
        command: help.usage,
        usage: help.usage,
        description: help.description,
        type: 'action',
        category: help.category,
        source: parent.source,
        availability: HELP_CHECK_AVAILABILITY[help.check],
        dependencies: help.dependencies === 'none' ? undefined : help.dependencies,
        examples: maybeList([help.example]),
        aliases: maybeList((parent.docs?.aliases ?? [])
          .filter(({ subcommand }) => help.name === `${parentName}-${subcommand}`)
          .map(({ alias }) => `${parentName} ${alias}`)),
      };
    }

    const implementation = implementations.get(help.name);

    if (!implementation) {
      throw new Error(`${HELP_SOURCE}: no implementation source found for ${help.name}`);
    }

    const implementationKind = implementation.type === 'global_alias' ? 'alias' : implementation.type;
    if (implementationKind !== help.kind) {
      throw new Error(
        `${HELP_SOURCE}: ${help.name} is registered as ${help.kind}, but ${implementation.source} defines ${implementationKind}`,
      );
    }

    const docs = implementation.docs ?? {};
    const examples = maybeList([...(docs.examples ?? []), help.example]);
    return {
      name: help.name,
      command: implementation.type === 'function' ? help.usage : implementation.command,
      usage: help.usage,
      description: help.description,
      type: implementation.type,
      category: help.category,
      source: implementation.source,
      availability: implementation.type === 'global_alias'
        ? globalAliasAvailability(help.check === 'none' ? undefined : help.check)
        : HELP_CHECK_AVAILABILITY[help.check],
      dependencies: help.dependencies === 'none' ? undefined : help.dependencies,
      examples,
      features: docs.features,
      notes: docs.notes,
      requires: docs.requires,
      optional: docs.optional,
      interactive: docs.interactive,
      terminalAdaptive: docs.terminalAdaptive,
    };
  });
}

// Availability and dependency strings quote the same shell floor; anything
// else reproduces the contradictory guidance this check exists to prevent.
function parseTipLiteral(text) {
  const words = parseShellWords(text.trim());
  return words.length === 1 ? words[0] : undefined;
}

// Base-pool tips sit outside every condition, so the pool alone cannot vouch
// for them. The catalogue phrases actions as "Run <command> …" or
// "Use <command> …"; when that exact token is a catalogue command, the tip's
// action needs what the command needs. Mentions elsewhere in the tip text
// (piped targets, alternatives) are deliberately ignored.
function referencedCommandAvailability(text, availabilityByName) {
  const action = text.match(/^(?:Run|Use)\s+(\S+)/);
  return action ? availabilityByName.get(action[1]) : undefined;
}

function extractTips(availabilityByName) {
  const tipRecords = [];
  let inTipPool = false;
  const conditionStack = [];

  const addTip = (text) => {
    const condition = conditionStack.join(' && ');
    // Conditional pools already gate their tips on real runtime checks; only
    // unconditional tips need the referenced command's requirements.
    const commandAvailability =
      conditionStack.length === 0 ? referencedCommandAvailability(text, availabilityByName) : undefined;

    tipRecords.push({
      text,
      category: inferTipCategory(text),
      source: inferTipSource(condition, text),
      availability: commandAvailability ?? describeCondition(condition) ?? 'Always available',
    });
  };

  for (const [index, rawLine] of readSource(TIPS_SOURCE).split('\n').entries()) {
    const raw = rawLine;
    const line = raw.trim();

    if (/^\s*if\b/.test(raw)) {
      conditionStack.push(line);
      continue;
    }
    if (/^\s*elif\b/.test(raw) && conditionStack.length > 0) {
      conditionStack[conditionStack.length - 1] = line;
      continue;
    }
    if (/^\s*else\b/.test(raw)) {
      continue;
    }
    if (/^\s*fi\b/.test(raw) || line.startsWith('fi')) {
      conditionStack.pop();
      continue;
    }

    const inlineTipMatch = line.match(/^_zsh_tip_pool\+?=\((.+)\)$/);
    if (inlineTipMatch) {
      const tip = parseTipLiteral(inlineTipMatch[1]);
      if (!tip) {
        throw new Error(`${TIPS_SOURCE}:${index + 1}: could not parse inline tip`);
      }
      addTip(tip);
      continue;
    }

    if (line === '_zsh_tip_pool=(' || line === '_zsh_tip_pool+=(') {
      inTipPool = true;
      continue;
    }

    if (inTipPool && line === ')') {
      inTipPool = false;
      continue;
    }

    if (!inTipPool) {
      continue;
    }

    if (!line || line.startsWith('#')) {
      continue;
    }

    const tip = parseTipLiteral(line);
    if (!tip) {
      throw new Error(`${TIPS_SOURCE}:${index + 1}: could not parse tip literal`);
    }
    addTip(tip);
  }

  if (tipRecords.length === 0) {
    throw new Error(`${TIPS_SOURCE}: no tips found`);
  }

  const uniqueTips = dedupeBy(tipRecords, (tip) => tip.text);
  if (uniqueTips.length !== tipRecords.length) {
    throw new Error(`${TIPS_SOURCE}: duplicate tips found`);
  }

  return tipRecords;
}

function main() {
  ensureSourceFilesAvailable();

  const catalogue = extractHelpCatalogue();
  validateGuideCoverage(catalogue);

  const metadata = registryMetadata(readSource(HELP_SOURCE), catalogue.map((record) => record.name));
  const commands = buildCommands(catalogue).map((command) => ({ ...command, ...metadata.get(command.name) }));
  validateCommandSemantics(commands, FZF_MIN_VERSION);
  const availabilityByName = new Map(
    commands.filter((command) => command.availability).map((command) => [command.name, command.availability]),
  );
  const tips = extractTips(availabilityByName);
  // Stable IDs: commands by slug(name), tips by hash(text) — survives catalogue reorder
  const seenCommandIds = new Set();
  const contentCommands = [...commands]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((command) => {
      const slug = commandSlug(command.name);
      let id = `command-${slug}`;
      let suffix = 2;
      while (seenCommandIds.has(id)) {
        id = `command-${slug}-${suffix++}`;
      }
      seenCommandIds.add(id);
      return { id, ...command };
    });
  const seenTipIds = new Set();
  const contentTips = [...tips]
    .sort((a, b) => a.text.localeCompare(b.text))
    .map((tip) => {
      let id = `tip-${hashString(tip.text).slice(0, 8)}`;
      let suffix = 2;
      while (seenTipIds.has(id)) {
        id = `tip-${hashString(`${tip.text}:${suffix++}`).slice(0, 8)}`;
      }
      seenTipIds.add(id);
      const name = tip.text.match(/^(?:Run|Use)\s+(\S+)/)?.[1];
      const command = contentCommands.find((item) => item.name === name);
      return {
        id,
        ...tip,
        ...(command ? { commandId: command.id, commandName: command.name, ...tipExample(tip.text, command) } : {}),
      };
    });

  const manifest = { ...SOURCE_REVISION, schemaVersion: 12, fzfMinimum: FZF_MIN_VERSION };
  const guide = rewriteGuideLinks(readSource(GUIDE_SOURCE), manifest.repository, manifest.commit);
  const guidePages = generateGuideDocs(guide);
  const outputs = [
    { filePath: path.join(DATA_DIR, 'source.json'), contents: serializeJson(manifest) },
    { filePath: path.join(DATA_DIR, 'commands.json'), contents: serializeJson(contentCommands) },
    { filePath: path.join(DATA_DIR, 'tips.json'), contents: serializeJson(contentTips) },
    { filePath: path.join(DATA_DIR, 'docs-links.json'), contents: serializeJson(guidePages.anchors) },
    { filePath: path.join(DATA_DIR, 'docs-search.json'), contents: serializeJson(guideSearchIndex(guidePages.pages)) },
    ...guidePages.pages.map((page) => ({
      filePath: path.join(DATA_DIR, '../content/docs/docs', `${page.slug}.md`),
      contents: `---\ntitle: ${JSON.stringify(page.title)}\ndescription: ${JSON.stringify(page.description)}\n---\n\n${page.body.trim()}\n`,
    })),
  ];
  const docsDir = path.join(DATA_DIR, '../content/docs/docs');
  const expectedDocs = new Set(guidePages.pages.map((page) => `${page.slug}.md`));
  const obsoleteDocs = generatedDocsFiles(docsDir).filter((name) => !expectedDocs.has(name));

  if (CHECK_ONLY) {
    const staleFiles = outputs
      .filter(({ filePath, contents }) => !isCurrentFile(filePath, contents))
      .map(({ filePath }) => path.relative(process.cwd(), filePath));

    staleFiles.push(...obsoleteDocs.map((name) => path.relative(process.cwd(), path.join(docsDir, name))));
    if (staleFiles.length > 0) {
      throw new Error(`Generated data is stale: ${staleFiles.join(', ')}. Run npm run sync.`);
    }

    console.log(`[extract] Verified ${commands.length} commands and ${tips.length} tips against ${ZSH_DIR}.`);
    return;
  }

  ensureDataDir();
  for (const { filePath, contents } of outputs) {
    writeGeneratedFile(filePath, contents);
  }
  for (const name of obsoleteDocs) fs.unlinkSync(path.join(docsDir, name));

  console.log(`[extract] Synced ${commands.length} commands and ${tips.length} tips from ${ZSH_DIR}.`);
}

main();
