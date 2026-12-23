export interface Entry { title: string; topic?: string; url: string; text: string }
/** Normalized title, topic and text of an entry. normalize() maps characters one-to-one. */
export type IndexedEntry = Entry & { lower: [title: string, topic: string, text: string] };
interface Needle { text: string; whole: boolean }

/** Words that readers use for an item that has a different name in the Guide. */
const synonyms = new Map([
  ['clipboard', ['copy', 'paste']],
  ['folder', ['directory', 'directories']],
  ['keyring', ['credential', 'secret service']],
  ['password', ['credential']],
  ['shortcut', ['keybindings']],
]);

// Key names agree with "-" and with "+": the reader can enter ctrl-r or Ctrl+R.
export const normalize = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\b(ctrl|alt|shift|cmd|meta)\+/g, '$1-');
export const indexEntry = (entry: Entry): IndexedEntry => ({ ...entry, lower: [normalize(entry.title), normalize(entry.topic ?? ''), normalize(entry.text)] });

/** First position of a needle at or after `from`. "ls" is a whole word in "run ls", but not in "tools". */
const find = (text: string, { text: needle, whole }: Needle, from = 0) => {
  let at = text.indexOf(needle, from);
  // An option keeps its dashes: "--pick" contains the whole word "pick".
  while (whole && at >= 0 && /^\w|[\w-]$/.test(`${text[at - 1] ?? ' '}${text[at + needle.length] ?? ' '}`)) at = text.indexOf(needle, at + 1);
  return at;
};
const count = (text: string, needle: Needle) => {
  let total = 0;
  for (let at = find(text, needle); at >= 0 && total < 9; at = find(text, needle, at + 1)) total += 1;
  return total;
};

/** Entries that contain each word of the query, with the best section first. */
export function rank(entries: IndexedEntry[], query: string) {
  const words = query.split(/\s+/);
  const matches = [];
  for (const entry of entries) {
    const [title, topic, text] = entry.lower;
    // A heading is worth more than any quantity of text, and a full word more than a part of a word.
    let score = title.includes(query) ? 100 : 0;
    const needles: Needle[] = [];
    const found = words.every((word) => {
      let best = 0;
      for (const term of [word, ...(synonyms.get(word) ?? [])]) {
        for (const whole of [true, false]) {
          const needle = { text: term, whole };
          const value = (count(title, needle) * 50 + count(topic, needle) * 10 + count(text, needle)) * (whole ? 20 : 1) / (term === word ? 1 : 4);
          if (!value) continue;
          needles.push(needle);
          best = Math.max(best, value);
          break;
        }
      }
      score += best;
      return best;
    });
    if (found) matches.push({ entry, needles, score, start: needles.map((needle) => find(text, needle)).find((at) => at >= 0) ?? 0 });
  }
  return matches.sort((a, b) => b.score - a.score);
}

/** Appends the text with the matches in <mark>. Positions in the normalized text apply to the text on screen. */
export function highlight(target: Element, text: string, needles: Needle[]) {
  const lower = normalize(text);
  let index = 0;
  for (;;) {
    let start = -1;
    let length = 0;
    for (const needle of needles) {
      const at = find(lower, needle, index);
      if (at >= 0 && (start < 0 || at < start)) { start = at; length = needle.text.length; }
    }
    if (start < 0) break;
    target.append(text.slice(index, start), Object.assign(document.createElement('mark'), { textContent: text.slice(start, start + length) }));
    index = start + length;
  }
  target.append(text.slice(index));
}
