import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { RotateCcwIcon, SearchIcon, SearchXIcon } from 'lucide-react';

import { CategoryBadge, CategoryIcon } from '@/components/CategoryBadge';
import { CopyButton } from '@/components/CopyButton';
import { highlightText } from '@/components/HighlightText';
import { Badge } from '@/components/ui/badge';
import { categoryLabels, categoryOrder, type Category } from '@/lib/categories';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Kbd } from '@/components/ui/kbd';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDelayedText } from '@/hooks/useDelayedText';
import { useListState } from '@/hooks/useListState';
import { useSlashFocus } from '@/hooks/useSlashFocus';
import { matchesTerms, searchTerms } from '@/lib/search-terms';
import { commandHref, formatLabel, tipSourceLabel, type ShellTip } from '@/lib/shell-docs';

export const PAGE_SIZE = 24;
const initialState = { q: '', cat: 'all', count: PAGE_SIZE };

// Copying needs JavaScript, so copy buttons render only after hydration: the
// static HTML stays within its budget and no-JS readers get no dead controls.
const subscribeNever = () => () => {};
const useHydrated = () => useSyncExternalStore(subscribeNever, () => true, () => false);

function tipSearchText(tip: ShellTip): string {
  return [tip.text, categoryLabels[tip.category] ?? tip.category, tip.source, tip.availability]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();
}

// A tip's runnable segment renders as inline code with its command linked;
// older or prose-only tips fall back to linking the leading command name.
function TipText({ tip, query }: { tip: ShellTip; query: string }) {
  const href = tip.commandId ? commandHref({ id: tip.commandId }) : undefined;
  const exampleStart = tip.example ? tip.text.indexOf(tip.example) : -1;
  if (href && tip.example && tip.commandName && exampleStart >= 0) {
    return (
      <>
        {highlightText(tip.text.slice(0, exampleStart), query)}
        <code translate="no">
          <a className="text-link" href={href} translate="no">{tip.commandName}</a>
          {highlightText(tip.example.slice(tip.commandName.length), query)}
        </code>
        {highlightText(tip.text.slice(exampleStart + tip.example.length), query)}
      </>
    );
  }
  const nameStart = tip.commandName ? tip.text.indexOf(tip.commandName) : -1;
  if (href && tip.commandName && nameStart >= 0) {
    return (
      <>
        {highlightText(tip.text.slice(0, nameStart), query)}
        <a className="text-link" href={href} translate="no">{tip.commandName}</a>
        {highlightText(tip.text.slice(nameStart + tip.commandName.length), query)}
      </>
    );
  }
  return <>{highlightText(tip.text, query)}</>;
}

export default function TipsExplorer({ tips }: { tips: ShellTip[] }) {
  const searchRef = useRef<HTMLInputElement>(null);
  const hydrated = useHydrated();
  const listRef = useRef<HTMLDivElement>(null);
  // Index of the first tip revealed by "Show More", focused once it renders so
  // keyboard and screen-reader users continue from the new content.
  const revealedIndex = useRef<number | null>(null);

  const availableCategories = useMemo(() => {
    const present = Array.from(new Set(tips.map((tip) => tip.category as Category)));
    const known = categoryOrder.filter((category) => present.includes(category));
    const additional = present
      .filter((category) => !categoryOrder.includes(category as Category))
      .sort();
    return [...known, ...additional];
  }, [tips]);

  const clean = useCallback((next: typeof initialState) => (
    (availableCategories as string[]).includes(next.cat) ? next : { ...next, cat: 'all' }
  ), [availableCategories]);
  const { state: { q: query, cat: filter, count: visibleCount }, update } = useListState(initialState, clean, searchRef);
  // A new filter starts at the first tips again.
  const setFilters = (patch: { q?: string; cat?: string }) => update({ count: PAGE_SIZE, ...patch });

  useEffect(() => {
    const index = revealedIndex.current;
    if (index === null) return;
    revealedIndex.current = null;
    const tip = listRef.current?.querySelectorAll<HTMLElement>('[role="listitem"]')[index];
    tip?.focus({ preventScroll: true });
    // WebKit does not reliably scroll on programmatic focus; scroll explicitly.
    tip?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [visibleCount]);

  useSlashFocus(searchRef, {
    onClear: () => update({ q: '', count: PAGE_SIZE }),
  });

  const normalizedQuery = useMemo(() => query.trim().toLowerCase(), [query]);

  const texts = useMemo(() => tips.map(tipSearchText), [tips]);
  // All tips that match the text. The counts and the results filter this same list.
  const matches = useMemo(() => {
    const terms = searchTerms(normalizedQuery, texts);
    return tips.filter((_, index) => matchesTerms(texts[index], terms));
  }, [normalizedQuery, texts, tips]);

  const filteredTips = useMemo(
    () => (filter === 'all' ? matches : matches.filter((tip) => tip.category === filter)),
    [filter, matches],
  );

  const visibleTips = useMemo(() => filteredTips.slice(0, visibleCount), [filteredTips, visibleCount]);

  const counts = useMemo(() => {
    const acc: Record<string, number> = { all: matches.length };
    for (const tip of matches) acc[tip.category] = (acc[tip.category] ?? 0) + 1;
    return acc;
  }, [matches]);

  const selectItems = [
    { value: 'all', label: `All categories (${counts.all})` },
    ...availableCategories.map((category) => ({
      value: category,
      label: `${categoryLabels[category] ?? formatLabel(category)} (${counts[category] ?? 0})`,
    })),
  ];

  const tipCount = `${filteredTips.length} tip${filteredTips.length === 1 ? '' : 's'}`;
  const spokenCount = useDelayedText(tipCount);
  const categoryLabel = categoryLabels[filter] ?? formatLabel(filter);

  const clearSearch = () => {
    setFilters({ q: '', cat: 'all' });
    searchRef.current?.focus();
  };

  return (
    <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 motion-safe:animate-in motion-safe:fade-in" aria-label="Tips search and results">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-[minmax(0,1fr)_16rem]" data-list-controls>
        <div className="min-w-0">
          <p role="status" className="sr-only">{spokenCount}</p>
          <label htmlFor="tips-search" className="sr-only">
            Search tips
          </label>
          <InputGroup className="h-12">
            <InputGroupAddon align="inline-start">
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              id="tips-search"
              name="tips-search"
              type="search"
              placeholder="Search tips…"
              value={query}
              onChange={(event) => setFilters({ q: event.target.value })}
              autoComplete="off"
              spellCheck={false}
            />
            <InputGroupAddon align="inline-end" className="gap-2">
              <span className="text-sm tabular-nums" data-list-results>
                {tipCount}
              </span>
              <Kbd className="keyboard-hint hidden sm:inline-flex" aria-hidden="true">
                /
              </Kbd>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <div className="min-w-0">
          <Select
            name="tip-category"
            value={filter}
            onValueChange={(value) => {
              if (value) setFilters({ cat: value });
            }}
            items={selectItems}
          >
            <SelectTrigger
              className="w-full data-[size=default]:h-11 sm:data-[size=default]:h-12"
              aria-label="Filter tips by category"
            >
              <CategoryIcon category={filter} className="text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectGroup>
                <SelectLabel>Tip categories</SelectLabel>
                {selectItems.map((item) => (
                  <SelectItem
                    key={item.value}
                    value={item.value}
                    disabled={!counts[item.value] && filter !== item.value}
                  >
                    <CategoryIcon category={item.value} className="text-muted-foreground" />
                    <span className="flex-1">{item.label}</span>
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filteredTips.length === 0 ? (
        <Empty className="min-h-52 gap-3 border p-5">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              <h2>No tip matches</h2>
            </EmptyTitle>
            <EmptyDescription>
              {matches.length > 0
                ? <>No tip in the category “{categoryLabel}” matches “{query.trim()}”. {matches.length} {matches.length === 1 ? 'tip' : 'tips'} in other categories {matches.length === 1 ? 'matches' : 'match'}.</>
                : <>There is no result for “{query.trim()}”. Clear the search to see all tips.</>}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {matches.length > 0 && (
              <Button
                type="button"
                onClick={() => {
                  setFilters({ cat: 'all' });
                  searchRef.current?.focus();
                }}
              >
                Search all categories
              </Button>
            )}
            <Button type="button" variant="outline" onClick={clearSearch}>
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              Clear the search
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div ref={listRef} role="list" className="border-y" data-list-results>
            {visibleTips.map((tip) => {
              const sourceLabel = tipSourceLabel(tip, categoryLabels[tip.category] ?? formatLabel(tip.category));
              return (
              <div key={`${tip.category}:${tip.text}`} role="listitem" tabIndex={-1} className="tip-row">
                <p className="tip-row-text">
                  <TipText tip={tip} query={query} />
                </p>
                {tip.availability && <p className="tip-row-note">{highlightText(tip.availability, query)}</p>}
                <div className="tip-row-meta">
                  <CategoryBadge category={tip.category} />
                  {sourceLabel && <Badge variant="plain">{sourceLabel}</Badge>}
                </div>
                {hydrated && tip.example && tip.exampleCopyable && (
                  <span className="tip-row-copy">
                    <CopyButton text={tip.example} label={`Copy command: ${tip.example}`} className="size-7" />
                  </span>
                )}
              </div>
              );
            })}
          </div>
          {visibleTips.length < filteredTips.length && (
            <div className="flex justify-center pt-4" data-list-controls>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-auto min-h-11 max-w-full whitespace-normal"
                onClick={() => {
                  revealedIndex.current = visibleTips.length;
                  update({ count: visibleCount + PAGE_SIZE });
                }}
              >
                Show {Math.min(PAGE_SIZE, filteredTips.length - visibleTips.length)} more tips
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
