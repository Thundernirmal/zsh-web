// The global aliases exist only with this setting: 70-globals.zsh tests it when
// init.zsh loads. The tool check of the registry is a second condition.
export const GLOBAL_ALIAS_AVAILABILITY = 'Off by default. Set ZSH_GLOBAL_ALIASES=1 before you load init.zsh.';

export function globalAliasAvailability(tool) {
  return tool ? `${GLOBAL_ALIAS_AVAILABILITY} The tool ${tool} must also be installed.` : GLOBAL_ALIAS_AVAILABILITY;
}

export function describeCommandCondition(condition) {
  const expression = condition.trim()
    .replace(/^if\s+\(\(\s*/, '')
    .replace(/\s*\)\)\s*;?\s*then$/, '');
  if (!/^\$\+commands\[[\w.+-]+\](?:\s*(?:&&|\|\|)\s*\$\+commands\[[\w.+-]+\])*$/.test(expression)) return undefined;
  const names = [...expression.matchAll(/\$\+commands\[([\w.+-]+)\]/g)].map((match) => match[1]);
  const any = expression.includes('||');
  if (any && expression.includes('&&')) return undefined;
  const joined = names.length < 2 ? names[0]
    : names.length === 2 ? names.join(any ? ' or ' : ' and ')
      : `${names.slice(0, -1).join(', ')}, ${any ? 'or' : 'and'} ${names.at(-1)}`;
  return `Available when ${joined} ${any || names.length === 1 ? 'is' : 'are'} installed`;
}

// The site shows public commands. If an alias runs a private function, give the
// tool and the options that the function runs in the usual case.
export function aliasExpansion(command, source) {
  if (!/^_\w+$/.test(command)) return command;
  const start = source.indexOf(`${command}() {`);
  const call = start === -1 ? null : source.slice(start).match(/^\s*command "\$(\w+)" (.+) "\$@"$/m);
  const tool = call && source.match(new RegExp(String.raw`^\s*typeset -g ${call[1]}=([\w-]+)$`, 'm'))?.[1];
  if (!tool) throw new Error(`Could not read the command that the private function ${command} runs`);
  return `${tool} ${call[2]}`;
}

export function parseShellWords(line) {
  const words = [];
  let current = '';
  let quote = null;
  let started = false;

  const pushCurrent = () => {
    if (!started) {
      return;
    }

    words.push(current);
    current = '';
    started = false;
  };

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (quote === "'") {
      if (char === "'") {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }

    if (quote === '"') {
      if (char === '"') {
        quote = null;
      } else if (char === '\\' && index + 1 < line.length) {
        index += 1;
        current += line[index];
      } else {
        current += char;
      }
      continue;
    }

    if (/\s/.test(char)) {
      pushCurrent();
      continue;
    }

    if (char === '#') {
      if (!started) {
        break;
      }
      current += char;
      continue;
    }

    if (char === "'" || char === '"') {
      quote = char;
      started = true;
      continue;
    }

    if (char === '\\' && index + 1 < line.length) {
      index += 1;
      current += line[index];
      started = true;
      continue;
    }

    current += char;
    started = true;
  }

  if (quote) {
    throw new Error(`Unterminated ${quote} quote in: ${line}`);
  }

  pushCurrent();
  return words;
}

/** True if the code of a function prints its own help text. */
export const printsHelpText = (body) => /^\s*print(?:\s+-r\s+--)?\s+(['"])Usage:/m.test(body);

/** True if the function has an option that prints a help text. */
export const acceptsHelp = (body) => /^\s*(?:[\w-]+\|)*-h\|--help(?:\|[\w-]+)*\)/m.test(body);

// The two forms of the message that a command prints if it has no terminal.
export const needsInteractiveTerminal = (body) => /requires an interactive terminal|an interactive terminal is required/.test(body);

// Reads the help text of a command: the lines that a usage function prints, from
// `Usage:` to the first statement that prints nothing. A line that is more
// indented than the items of its section continues the item before it. A list
// without a title, such as `  demo --all    Show all items`, gives subcommands
// and options.
export function parseHelpText(body) {
  const sections = new Map();
  const paragraphs = [];
  const untitled = [];
  let summary = '';
  let started = false;
  let block;

  for (const line of body.split('\n')) {
    const match = line.match(/^\s*print(?:\s+-r\s+--)?(?:\s+(['"])(.*)\1)?\s*$/);
    if (!started) {
      started = Boolean(match?.[2]?.startsWith('Usage:'));
      continue;
    }
    if (!match) break;
    const text = match[2] ?? '';
    const indent = text.search(/\S/);
    if (indent === -1) {
      block = undefined;
    } else if (indent === 0 && text.endsWith(':')) {
      block = { items: [] };
      sections.set(text.slice(0, -1), block.items);
    } else if (!block && indent > 0 && /\S\s{2,}\S/.test(text)) {
      block = { indent, items: untitled };
      untitled.push(text.trim());
    } else if (!block) {
      // The first paragraph starts with a summary, which the registry also has.
      const isIntroduction = sections.size === 0 && paragraphs.length === 0;
      block = { items: paragraphs };
      if (isIntroduction) summary = text.match(/^.+?\.(?=\s|$)/)?.[0] ?? '';
      paragraphs.push(isIntroduction ? text.slice(summary.length).trim() : text);
    } else if (block.items === paragraphs || indent > block.indent) {
      block.items.push(`${block.items.pop() ?? ''} ${text.trim()}`.trim());
    } else {
      block.indent = indent;
      block.items.push(text.trim().replace(/^(?:[-*]|\d+\.)\s+/, ''));
    }
  }

  // The next sentence can refer to the summary, for example "If these tools are not installed".
  if (/^(?:\w+ )?(?:these|they)\b/i.test(paragraphs[0] ?? '')) paragraphs[0] = `${summary} ${paragraphs[0]}`;

  const take = (title) => {
    const items = sections.get(title) ?? [];
    sections.delete(title);
    return items;
  };
  return {
    commands: [...take('Commands'), ...untitled.filter((item) => !item.startsWith('-'))],
    options: [...take('Options'), ...take('Flags'), ...untitled.filter((item) => item.startsWith('-'))],
    examples: take('Examples'),
    // A section that has no field of its own becomes one note. In its items, a
    // wide space separates a term from its explanation.
    notes: [
      ...take('Notes'),
      ...[...sections].map(([title, items]) => `${title}: ${items
        .map((item, index) => item.replace(/\s{2,}/, ': ') + (index === items.length - 1 || /[.!?]$/.test(item) ? '' : ';'))
        .join(' ')}`),
      ...paragraphs.filter(Boolean),
    ],
  };
}

export function validateCommandSemantics(commands, fzfMinimum) {
  for (const command of commands) {
    for (const field of ['availability', 'dependencies']) {
      const value = command[field];
      if (!value) {
        continue;
      }

      const quotedFloors = value.match(/fzf\s+\d+\.\d+(?:\.\d+)?\+/g) ?? [];
      const mismatched = quotedFloors.filter((label) => label !== `fzf ${fzfMinimum}+`);
      if (mismatched.length > 0) {
        throw new Error(
          `${command.name} ${field} quotes ${mismatched.join(', ')}; the authoritative floor is fzf ${fzfMinimum}+`,
        );
      }
    }
  }
}

// Required positional arguments in a usage line: top-level <placeholders>
// outside any [optional] group.
function requiredArguments(usage) {
  let depth = 0;
  let count = 0;
  for (const [token] of usage.matchAll(/\[|\]|<[^>]+>/g)) {
    if (token === '[') depth += 1;
    else if (token === ']') depth -= 1;
    else if (depth === 0) count += 1;
  }
  return count;
}

// Whether a tip's example can run as written. It must supply every required
// argument of the command's usage (and, for a subcommand, of that feature's
// usage), and must not spell a placeholder in capitals (`DIR` for `<dir>`).
// Values of options that take an argument (`--destination <dir>`) are not
// positional; everything after `--` is.
function isCompleteInvocation(example, command) {
  const usage = command.type === 'alias' ? (command.usage ?? '') : (command.command ?? command.usage ?? '');
  const featureUsages = (command.features ?? []).map((feature) => feature.split(/\s{2,}/)[0]);
  const syntax = [usage, ...featureUsages, ...(command.notes ?? [])].join('\n');
  const placeholders = new Set([...syntax.matchAll(/<([^<>]+)>|\[([^[\]<>]+)\]/g)]
    .flatMap((match) => (match[1] ?? match[2]).split(/[|\s]+/))
    .map((word) => word.replace(/\.{3}$/, '').toLowerCase())
    .filter((word) => /^[a-z][a-z0-9_-]*$/.test(word)));
  const valueOptions = new Set([...syntax.matchAll(/(?:^|[\s[])(--?[A-Za-z][\w-]*)\s+<[^>]+>/gm)].map((match) => match[1]));
  const words = example.split(/\s+/).slice(1);
  const positionals = [];
  let optionsEnded = false;
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];
    if (/^[A-Z][A-Z0-9_]*$/.test(word) && placeholders.has(word.toLowerCase())) return false;
    if (optionsEnded || !word.startsWith('-') || word === '-') positionals.push(word);
    else if (word === '--') optionsEnded = true;
    else if (valueOptions.has(word)) {
      const value = words[++index];
      if (value === undefined || (/^[A-Z][A-Z0-9_]*$/.test(value) && placeholders.has(value.toLowerCase()))) return false;
    }
  }
  let required = requiredArguments(usage);
  const subcommand = positionals[0] && featureUsages.find((feature) => feature.split(/\s+/)[0] === positionals[0]);
  if (subcommand) required = Math.max(required, 1 + requiredArguments(subcommand.split(/\s+/).slice(1).join(' ')));
  return positionals.length >= required;
}

// The runnable part of a "Run …"/"Use …" tip: the words after the verb up to
// the first connective or semicolon, which must begin with the tip's command.
// Copy is offered only for complete, concrete invocations: no
// <placeholder>/[optional] syntax, no global aliases (which only work after
// another command), and every required argument supplied.
export function tipExample(text, command) {
  if (!command) return undefined;
  const segment = text.match(/^(?:Run|Use)\s+(.+?)(?:\s+(?:to|for|before|after|with|when|while|in|if|until|instead|or|and|then)\b|;|$)/)?.[1]?.trim();
  if (!segment || (segment !== command.name && !segment.startsWith(`${command.name} `))) return undefined;
  const copyable = command.type !== 'global_alias' && !/[<[]/.test(segment) && isCompleteInvocation(segment, command);
  return { example: segment, ...(copyable ? { exampleCopyable: true } : {}) };
}

// The statements a guard runs when it holds, up to its elif/else/fi.
function guardBranch(body, guardIndex) {
  const thenMatch = /\bthen\b/.exec(body.slice(guardIndex));
  if (!thenMatch) return [];
  const statements = body.slice(guardIndex + thenMatch.index + thenMatch[0].length)
    .split(/[\n;]/)
    .map((statement) => statement.trim())
    .filter(Boolean);
  const branch = [];
  let depth = 0;

  for (const statement of statements) {
    if (/^if\b/.test(statement)) depth += 1;
    else if (depth === 0 && /^(?:elif|else|fi)\b/.test(statement)) break;
    else if (/^fi\b/.test(statement)) depth -= 1;
    branch.push(statement);
  }

  return branch;
}

// `git` or `gitcount` as a command word in tip text. A `.git` directory path
// mentions the word without being a git command.
export const GIT_COMMAND_WORD = String.raw`(?<!\.)\bgit(?:count)?\b`;

const SYMBOL_NAMES = { '.': 'dot', '-': 'dash' };

// The part of a page URL that names the command. A name without letters or
// digits, such as `..`, uses the names of its symbols.
export function commandSlug(name) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    || [...name].map((symbol) => SYMBOL_NAMES[symbol]).join('-');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`The command ${name} has no slug. Add its symbols to SYMBOL_NAMES`);
  return slug;
}

// The first matching rule wins; text no rule recognizes is a general utility tip.
const TIP_CATEGORY_RULES = [
  { category: 'security', pattern: /\bcgm\b|credential|secret service/ },
  { category: 'pipe', pattern: /\bpipe\b|stderr|stdout|\bnul\b|\bne\b|wc -l/ },
  { category: 'globbing', pattern: /glob|glob_dots|numeric_glob_sort|extended_glob|\*\(d\)|dotfiles/ },
  { category: 'history', pattern: /\bhistory\b|hist_ignore_space|ctrl\+r/ },
  { category: 'nix', pattern: /\bnpkg\b|\bnix\b|\bnixpkgs\b/ },
  { category: 'packages', pattern: /\bupkg\b|package managers?|outdated packages|arch-family|aur updates?|flatpak|\bnpm\b/ },
  { category: 'network', pattern: /\bports\b|\bmyip\b|\bweather\b|\bheaders\b|https|http/ },
  { category: 'git', pattern: new RegExp(String.raw`${GIT_COMMAND_WORD}|\bglog\b|\bgpr\b|\bgun\b|\bgcount\b|\bcroot\b|\bfbr\b|\bgs\b|\bgd\b|\bgaa?\b|\bgco\b|\bgb\b`) },
  { category: 'process', pattern: /\bfkill\b|process(?:es)?|sigterm|sigkill|send a signal/ },
  { category: 'fzf', pattern: /ctrl\+t|alt\+c|\bzi\b|fuzzy|selected file path/ },
  { category: 'navigation', pattern: /auto_cd|director(?:y|ies)|directory stack|pushd|popd|dirs -v|previous directory|\bcd\b|\bll\b|\blt\b|move up|go up|\bz\s+<|\bzwork\b/ },
  { category: 'search', pattern: /\bff\b|\bft\b|todo|search (?:text|file contents)|find files?/ },
  { category: 'viewing', pattern: /\bpeek\b|preview a file|file preview/ },
  { category: 'shell', pattern: /\bzhelp\b|spell-correction|completion|case-insensitive|press tab|shell/ },
];

export function inferTipCategory(text) {
  const lower = text.toLowerCase();

  for (const rule of TIP_CATEGORY_RULES) {
    if (rule.pattern.test(lower)) {
      return rule.category;
    }
  }

  return 'utility';
}

// `command -v tool` and `whence -p tool` (a PATH-only lookup that ignores
// aliases and functions) both probe for an installed command.
const COMMAND_PROBE = String.raw`(?:command -v|(?:builtin\s+)?whence -p)`;

// A missing command is required only when its guard stops the function;
// guards that report and continue (zdoctor probes) are optional checks.
export function inferFunctionDependencies(body) {
  const requires = [];
  const optional = [];
  const ignored = new Set(['command', 'git', 'curl', 'ss', 'find', 'grep', 'diff']);
  const lines = body.split('\n');
  const caseStack = [];
  const caseRanges = [];
  let offset = 0;

  for (const line of lines) {
    if (/^\s*case\b.*\bin\b/.test(line)) {
      caseStack.push(offset);
    } else if (/^\s*esac\b/.test(line)) {
      const start = caseStack.pop();
      if (start !== undefined) {
        caseRanges.push({ start, end: offset + line.length });
      }
    }
    offset += line.length + 1;
  }

  while (caseStack.length > 0) {
    const start = caseStack.pop();
    caseRanges.push({ start, end: body.length });
  }

  const isInsideCaseStatement = (index) =>
    caseRanges.some((range) => index >= range.start && index <= range.end);
  const exits = (index) => guardBranch(body, index).some((statement) => /^(?:return|exit)\b/.test(statement));
  const requiredGuards = [
    { regex: new RegExp(String.raw`if\s+!\s+${COMMAND_PROBE} ([A-Za-z0-9._+-]+)\b`, 'g'), stops: exits },
    { regex: new RegExp(String.raw`${COMMAND_PROBE} ([A-Za-z0-9._+-]+)[^\n]*\|\|[^\n]*(?:required|return 1)`, 'g'), stops: () => true },
  ];

  for (const { regex, stops } of requiredGuards) {
    for (const match of body.matchAll(regex)) {
      const dependency = match[1];
      if (ignored.has(dependency)) continue;
      if (isInsideCaseStatement(match.index) || !stops(match.index)) {
        optional.push(dependency);
      } else {
        requires.push(dependency);
      }
    }
  }

  for (const match of body.matchAll(new RegExp(String.raw`(?:if|elif)\s+${COMMAND_PROBE} ([A-Za-z0-9._+-]+)\b`, 'g'))) {
    const dependency = match[1];
    if (!ignored.has(dependency) && !requires.includes(dependency)) {
      optional.push(dependency);
    }
  }

  // `for tool in 7z 7zz 7za; do command -v $tool && break` picks the first available alternative.
  for (const match of body.matchAll(/\bfor\s+([A-Za-z_]\w*)\s+in\s+([^;\n]+)/g)) {
    const loopEnd = body.indexOf('done', match.index);
    const loop = body.slice(match.index, loopEnd === -1 ? body.length : loopEnd);
    if (!new RegExp(`command -v \\$${match[1]}\\b[^\\n]*&&\\s*break`).test(loop)) continue;
    for (const word of match[2].trim().split(/\s+/)) {
      const dependency = word.replace(/^(['"])(.*)\1$/, '$2');
      if (/^[A-Za-z0-9._+-]+$/.test(dependency) && !ignored.has(dependency)) {
        optional.push(dependency);
      }
    }
  }

  if (/\b_zsh_require_fzf\b/.test(body) && !requires.includes('fzf')) {
    requires.push('fzf');
  }

  return {
    requires: [...new Set(requires)],
    optional: [...new Set(optional)].filter((dependency) => !requires.includes(dependency)),
  };
}
