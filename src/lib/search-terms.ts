export function matchesQuery(text: string, query: string): boolean {
  return queryWords(query).every((word) => text.includes(word));
}

// Words that users type and the words that the reference uses for the same thing. In an object, a
// query such as "constructor" finds a function and not a list.
const synonyms = new Map([
  ['battery', ['performance profile']],
  ['checkout', ['check it out']],
  ['delete', ['remove']],
  ['dir', ['directory']],
  ['folder', ['directory']],
  ['folders', ['directory']],
  ['jump', ['go to']],
  ['password', ['credential']],
  ['passwords', ['credential']],
  ['secrets', ['credential']],
  ['size', ['disk space']],
  ['switch', ['select', 'check it out']],
  ['uninstall', ['remove']],
  ['unpack', ['extract']],
]);

const queryWords = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

/**
 * The terms to search `texts` for: one entry for each word, with each text that satisfies it. The
 * words of the query always have priority. Only a query that matches no text also accepts synonyms,
 * and ignores a number that is an argument, as in "port 3000".
 */
export function searchTerms(query: string, texts: string[]): string[][] {
  const words = queryWords(query);
  const strict = words.map((word) => [word]);
  if (texts.some((text) => matchesTerms(text, strict))) return strict;
  const names = words.filter((word) => !/^\d+$/.test(word));
  return (names.length > 0 ? names : words).map((word) => [word, ...(synonyms.get(word) ?? [])]);
}

export function matchesTerms(text: string, terms: string[][]): boolean {
  return terms.every((options) => options.some((option) => text.includes(option)));
}
