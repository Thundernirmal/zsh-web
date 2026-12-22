import type { ReactNode } from 'react';

const patterns = new Map<string, RegExp | undefined>();

/** One pattern for all words of the query. A word with one letter gets no highlight. */
function wordPattern(query: string) {
  const key = query.trim().toLowerCase();
  if (!patterns.has(key)) {
    const words = key.split(/\s+/)
      .filter((word) => word.length > 1)
      // A long word has priority over a short word that starts it.
      .sort((a, b) => b.length - a.length)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    patterns.set(key, words.length > 0 ? new RegExp(`(${words.join('|')})`, 'gi') : undefined);
  }
  return patterns.get(key);
}

export function highlightText(text: string, query: string): ReactNode {
  const pattern = wordPattern(query);
  if (!pattern) return text;

  // The pattern has one group, so each part with an odd index is a match.
  return text.split(pattern).map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="rounded-sm bg-primary/20 px-0.5 text-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
