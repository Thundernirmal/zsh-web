import type { ShellCommand } from '@/lib/shell-docs';

export type FeatureDetail = {
  usage: string;
  description: string;
  examples: string[];
  aliases?: string[];
};

export function commandId(command: ShellCommand): string {
  return `${command.type}:${command.name}`;
}

function normalizeCommandToken(token: string): string {
  return token.replace(/^['"]|['"]$/g, '').replace(/[,;:]$/, '');
}

function literalUsageTokens(usage: string): string[] {
  return usage
    .split(/\s+/)
    .map(normalizeCommandToken)
    .filter((token) => token && !/[<[\]]|\.\.\./.test(token));
}

export function splitFeature(feature: string) {
  // Long optional-argument syntax can consume the shell help column's padding.
  // Recognize that boundary without treating ordinary prose as command syntax.
  const parts = feature.match(/^(.+?)\s{2,}(.+)$/)
    ?? feature.match(/^([a-z][\w-]*(?:\s+(?:\[[^\]]+\]|<[^>]+>))+)\s+([A-Z].+)$/);
  return parts
    ? { usage: parts[1].trim(), description: parts[2].trim() }
    : { usage: '', description: feature.trim() };
}

export function splitExample(example: string) {
  const parts = example.match(/^(.*?)\s+#\s+(.+)$/);
  return parts
    ? { command: parts[1].trim(), annotation: parts[2].trim() }
    : { command: example.trim(), annotation: undefined as string | undefined };
}

function exampleArguments(command: ShellCommand, example: string): string[] {
  const { command: exampleCommand } = splitExample(example);
  const tokens = (exampleCommand.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? []).map(
    normalizeCommandToken,
  );
  if (tokens[0] === command.name) tokens.shift();
  return tokens;
}

function normalizeInvocation(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function isRedundantStandaloneExample(command: ShellCommand, example: string): boolean {
  const { command: exampleCommand, annotation } = splitExample(example);
  if (annotation) return false;
  const normalizedExample = normalizeInvocation(exampleCommand);
  return [command.name, command.command, command.usage]
    .filter((value): value is string => Boolean(value))
    .some((value) => normalizeInvocation(value) === normalizedExample);
}

function isRedundantFeatureExample(command: ShellCommand, usage: string, example: string): boolean {
  const { annotation } = splitExample(example);
  if (annotation) return false;
  const args = exampleArguments(command, example);
  const literals = literalUsageTokens(usage);
  return args.length === literals.length && args.every((arg, index) => arg === literals[index]);
}

function featureMatchScore(usage: string, args: string[]): number {
  const literals = literalUsageTokens(usage);
  if (literals.length === 0 || args.length === 0) return 0;
  let matched = 0;
  while (matched < literals.length && literals[matched] === args[matched]) matched += 1;
  if (matched === 0) return 0;
  return matched * 100 + (matched === literals.length ? 10 : 0);
}

export function buildFeatureDetails(command: ShellCommand) {
  const features: FeatureDetail[] = (command.features ?? []).map((feature) => ({
    ...splitFeature(feature),
    examples: [],
  }));
  const unmatchedExamples: string[] = [];
  // The help text marks the subcommand that runs when none is given, for
  // example "outdated    Show the available updates (default)".
  const defaultIndex = features.findIndex((feature) => /\(default\)$/i.test(feature.description));

  for (const example of command.examples ?? []) {
    const args = exampleArguments(command, example);
    let bestIndex = -1;
    let bestScore = 0;
    features.forEach((feature, index) => {
      const score = featureMatchScore(feature.usage, args);
      if (score > bestScore) {
        bestIndex = index;
        bestScore = score;
      }
    });
    if (bestIndex === -1) bestIndex = defaultIndex;
    if (bestIndex >= 0) {
      const feature = features[bestIndex];
      if (!isRedundantFeatureExample(command, feature.usage, example)) {
        feature.examples.push(example);
      }
    } else if (!isRedundantStandaloneExample(command, example)) {
      unmatchedExamples.push(example);
    }
  }
  const primary = features.filter((feature) => !/^Alias for /i.test(feature.description));
  const retained = [];
  for (const feature of features.filter((item) => /^Alias for /i.test(item.description))) {
    const targetName = feature.description.replace(/^Alias for /i, '').trim();
    const target = primary.find((item) => item.usage.split(/\s+/)[0] === targetName);
    if (!target) { retained.push(feature); continue; }
    target.aliases = [...(target.aliases ?? []), feature.usage];
    target.examples.push(...feature.examples);
  }
  return { features: [...primary, ...retained], unmatchedExamples };
}

// Registry notes such as "Flag: --only <list>   Comma-separated IDs" describe
// options; they are displayed, indexed and reported as Options, not Notes.
export function splitOptionNotes(notes: string[]) {
  const options: Array<{ flag: string; description: string }> = [];
  const remaining: string[] = [];
  for (const note of notes) {
    const match = note.match(/^Flag:\s+(\S.*?)(?:\s{2,}(\S.*))?$/);
    if (match) options.push({ flag: match[1].trim(), description: match[2]?.trim() ?? '' });
    else remaining.push(note);
  }
  return { options, remaining };
}
