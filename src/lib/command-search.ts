import { categoryLabels } from '@/lib/categories';
import { buildFeatureDetails, splitFeature, splitOptionNotes } from '@/lib/command-details';
import { matchesQuery } from '@/lib/search-terms';
import { typeLabels, type ShellCommand } from '@/lib/shell-docs';

/** The type and the category, with the words that the page shows. */
function visibleLabels(command: ShellCommand) {
  return [typeLabels[command.type][1], command.category && (categoryLabels[command.category] ?? command.category)];
}

function searchableFeatures(command: ShellCommand): string[] {
  return (command.features ?? []).flatMap((feature) => {
    const { usage } = splitFeature(feature);
    // The help text of some commands gives the name also.
    return usage && usage.split(' ')[0] !== command.name ? [feature, `${command.name} ${usage}`] : [feature];
  });
}

function meaningfulExamples(command: ShellCommand): string[] {
  const { features, unmatchedExamples } = buildFeatureDetails(command);
  return [...unmatchedExamples, ...features.flatMap((feature) => feature.examples)];
}

// Options as displayed: the flag followed by its description.
function optionTexts(command: ShellCommand) {
  return splitOptionNotes(command.notes ?? []).options.map(({ flag, description }) => `${flag} ${description}`.trim());
}

export function searchableText(command: ShellCommand): string {
  return [
    command.name,
    ...(command.aliases ?? []),
    command.command,
    command.usage,
    command.description,
    ...visibleLabels(command),
    command.source,
    command.availability,
    command.dependencies,
    ...meaningfulExamples(command),
    ...searchableFeatures(command),
    ...optionTexts(command),
    ...splitOptionNotes(command.notes ?? []).remaining,
    ...(command.requires ?? []),
    ...(command.optional ?? []),
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();
}

export function matchingDetailSections(command: ShellCommand, query: string): string[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return [];
  const summary = [command.name, command.description, ...visibleLabels(command), command.source]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (summary.includes(normalized)) return [];
  const fields: Array<[string, Array<string | undefined>]> = [
    ['Aliases', command.aliases ?? []],
    ['Command', [command.command]],
    ['Usage', [command.usage]],
    ['Availability', [command.availability]],
    ['Tools', [command.dependencies]],
    ['Required tools', command.requires ?? []],
    ['Optional tools', command.optional ?? []],
    ['Examples', meaningfulExamples(command)],
    ['Features', searchableFeatures(command)],
    ['Options', optionTexts(command)],
    ['Notes', splitOptionNotes(command.notes ?? []).remaining],
  ];
  return fields
    .filter(([, values]) => values.some((value) => value?.toLowerCase().includes(normalized)))
    .map(([label]) => label);
}

/**
 * The position of a match in the results. A smaller number is a better match: first the name, then the
 * description, then the syntax, options and examples, then all other data. In each group, the start of
 * a word is better than the middle of a word.
 */
export function matchRank(command: ShellCommand, terms: string[][]): number {
  const fields = [
    [command.name],
    [command.description],
    [command.usage, command.command, ...visibleLabels(command), ...searchableFeatures(command), ...optionTexts(command), ...meaningfulExamples(command)],
    [searchableText(command)],
  ].map((values) => values.filter(Boolean).join('\n').toLowerCase());
  // An alias has words. "install" is in "npkg uninstall", but it is the opposite, so only the start of a word counts.
  const aliasWords = (command.aliases ?? []).flatMap((alias) => alias.toLowerCase().split(' '));
  const rank = (term: string) => {
    if (!fields[0].includes(term) && aliasWords.some((word) => word.startsWith(term))) return 1;
    const field = fields.findIndex((text) => text.includes(term));
    if (field < 0) return fields.length * 2;
    // The name itself has no words, so only its start counts.
    const text = fields[field];
    let index = text.indexOf(term);
    while (index > 0 && (field === 0 || /[a-z0-9]/.test(text[index - 1]))) index = text.indexOf(term, index + 1);
    return field * 2 + (index < 0 ? 1 : 0);
  };
  const exact = terms.length === 1 && terms[0][0] === command.name.toLowerCase();
  return exact ? -1 : terms.reduce((total, options) => total + Math.min(...options.map(rank)), 0);
}

// Bounded optimal-string-alignment distance (an adjacent swap is one edit);
// returns limit + 1 once the bound is exceeded.
function editDistance(a: string, b: string, limit: number): number {
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMinimum = i;
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) current[j] = Math.min(current[j], before[j - 2] + 1);
      rowMinimum = Math.min(rowMinimum, current[j]);
    }
    if (rowMinimum > limit) return limit + 1;
    before = previous;
    previous = current;
  }
  return previous[b.length];
}

const isOpposite = (a: string, b: string) => ['un', 'de', 'dis', 'non'].some((prefix) => a === prefix + b || b === prefix + a);

/**
 * Suggest a corrected query when a search finds nothing: each word that
 * appears nowhere in `texts` is replaced by the closest corpus word (one edit
 * for 4–7 letters, two from 8). Returns the suggestion only if it matches.
 */
export function suggestQuery(query: string, texts: string[]): string | undefined {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return undefined;
  const vocabulary = [...new Set(texts.flatMap((text) => text.match(/[a-z0-9]+(?:[-.][a-z0-9]+)*/g) ?? []))]
    .filter((word) => word.length >= 3)
    .sort();
  let changed = false;
  const corrected = tokens.map((token) => {
    if (texts.some((text) => text.includes(token))) return token;
    const limit = token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0;
    let best: string | undefined;
    let bestDistance = limit + 1;
    for (const word of vocabulary) {
      if (Math.abs(word.length - token.length) > limit) continue;
      // "install" is not a correction of "uninstall": it is the opposite.
      if (isOpposite(token, word)) continue;
      const distance = editDistance(token, word, limit);
      if (distance < bestDistance) {
        best = word;
        bestDistance = distance;
      }
    }
    if (!best) return token;
    changed = true;
    return best;
  });
  const suggestion = corrected.join(' ');
  return changed && texts.some((text) => matchesQuery(text, suggestion)) ? suggestion : undefined;
}
