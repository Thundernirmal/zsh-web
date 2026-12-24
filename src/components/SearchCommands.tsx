import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ListFilterIcon, RotateCcwIcon, SearchIcon, SearchXIcon, XIcon } from 'lucide-react';

import { CategoryBadge, CategoryIcon } from '@/components/CategoryBadge';
import CommandDetails from '@/components/CommandDetails';
import { highlightText } from '@/components/HighlightText';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useDelayedText } from '@/hooks/useDelayedText';
import { useListState } from '@/hooks/useListState';
import { useSlashFocus } from '@/hooks/useSlashFocus';
import { categoryLabels, categoryOrder, type Category } from '@/lib/categories';
import { commandId } from '@/lib/command-details';
import {
  matchingDetailSections,
  matchRank,
  searchableText,
  suggestQuery,
} from '@/lib/command-search';
import { matchesTerms, searchTerms } from '@/lib/search-terms';
import { commandHref, commandLabel, formatLabel, typeLabels, type ShellCommand } from '@/lib/shell-docs';

type Filter = 'all' | ShellCommand['type'];

const validFilters = new Set<Filter>(['all', 'alias', 'global_alias', 'function', 'action']);
const initialState = { q: '', type: 'all' as Filter, cat: 'all', command: '', count: 0 };
type State = typeof initialState;

const categoryLabel = (category: string) => categoryLabels[category] ?? formatLabel(category);

interface SearchCommandsProps {
  commands: ShellCommand[];
}

// Removal controls must be real buttons: a clickable span is invisible to
// keyboard users and to assistive tech. Rendered as a badge-styled button with
// a 44px target on touch devices and a name that gives the result of the button.
function RemovableFilter({ onRemove, label }: { onRemove: () => void; label: string }) {
  return (
    <Badge
      render={<button type="button" />}
      variant="secondary"
      onClick={onRemove}
      aria-label={`${label}, remove filter`}
      className="h-auto min-h-11 max-w-full shrink cursor-pointer gap-1 px-3 text-left wrap-anywhere whitespace-normal hover:bg-destructive/20 focus-visible:ring-ring focus-visible:outline-hidden sm:pointer-fine:min-h-5 sm:pointer-fine:px-2"
    >
      <span className="min-w-0">{label}</span>
      <XIcon className="size-3 shrink-0" aria-hidden="true" />
    </Badge>
  );
}

export default function SearchCommands({ commands }: SearchCommandsProps) {
  const searchRef = useRef<HTMLInputElement>(null);

  const availableCategories = useMemo(() => {
    const present = Array.from(
      new Set(commands.map((c) => c.category).filter(Boolean) as Category[]),
    );
    const known = categoryOrder.filter((cat) => present.includes(cat));
    const additional = present.filter((cat) => !categoryOrder.includes(cat)).sort();
    return [...known, ...additional];
  }, [commands]);

  const corpus = useMemo(
    () => new Map(commands.map((c) => [commandId(c), searchableText(c)])),
    [commands],
  );
  const texts = useMemo(() => [...corpus.values()], [corpus]);

  const clean = useCallback((next: State, previous?: State): State => {
    if (!validFilters.has(next.type)) next = { ...next, type: 'all' };
    if (!(availableCategories as string[]).includes(next.cat)) next = { ...next, cat: 'all' };
    const open = commands.find((command) => commandId(command) === next.command);
    if (!open) return { ...next, command: '' };
    const type = next.type === 'all' || next.type === open.type;
    const cat = next.cat === 'all' || next.cat === open.category;
    const q = matchesTerms(corpus.get(next.command) ?? '', searchTerms(next.q, texts));
    if (type && cat && q) return next;
    // The user set a filter that hides the open row, so the row closes. In a link, the row has
    // priority, and the filters that hide it are removed.
    if (previous) return { ...next, command: '' };
    return { ...next, type: type ? next.type : 'all', cat: cat ? next.cat : 'all', q: q ? next.q : '' };
  }, [availableCategories, commands, corpus, texts]);
  const { state: { q: query, type: filter, cat: category, command: openId }, update, arrival } = useListState(initialState, clean, searchRef);
  const expanded = useMemo(() => (openId ? [openId] : []), [openId]);

  useSlashFocus(searchRef, {
    onClear: () => update({ q: '' }),
    onCloseExpanded: () => update({ command: '' }),
  });

  // Only a new visit with `?command=` moves to the row.
  useEffect(() => {
    if (!arrival?.command) return;
    const name = arrival.command.slice(arrival.command.indexOf(':') + 1);
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`[data-command="${CSS.escape(name)}"]`);
      row?.querySelector<HTMLElement>('[data-slot="accordion-trigger"]')?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [arrival]);

  // When a row opens, the open row above it closes. Keep the row that the user selected where it is.
  const selected = useRef<{ row: Element; top: number } | null>(null);
  useLayoutEffect(() => {
    const anchor = selected.current;
    if (!anchor) return;
    selected.current = null;
    window.scrollBy({ top: anchor.row.getBoundingClientRect().top - anchor.top, behavior: 'instant' });
  }, [openId]);

  const normalizedQuery = useMemo(() => query.trim().toLowerCase(), [query]);

  const terms = useMemo(() => searchTerms(normalizedQuery, texts), [normalizedQuery, texts]);
  // All commands that match the text. The counts and the results filter this same list.
  const matches = useMemo(
    () => commands.filter((command) => matchesTerms(corpus.get(commandId(command)) ?? '', terms)),
    [commands, corpus, terms],
  );

  const filteredCommands = useMemo(() => {
    const visible = matches.filter((command) => (
      (filter === 'all' || command.type === filter) && (category === 'all' || command.category === category)
    ));
    if (!normalizedQuery) return visible;
    return visible
      .map((command) => ({ command, rank: matchRank(command, terms) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ command }) => command);
  }, [category, filter, matches, normalizedQuery, terms]);

  // The commands that match the text, if the type and the category hide all of them.
  const hiddenMatches = normalizedQuery && filteredCommands.length === 0 ? matches.length : 0;

  // Only computed if no command matches the text: offer a typo-corrected query
  // that matches under the current type and category filters.
  const suggestion = useMemo(() => {
    if (matches.length > 0 || normalizedQuery.length === 0) return undefined;
    const texts = commands
      .filter((command) => (filter === 'all' || command.type === filter) && (category === 'all' || command.category === category))
      .map((command) => corpus.get(commandId(command)) ?? '');
    return suggestQuery(normalizedQuery, texts);
  }, [category, commands, corpus, filter, matches.length, normalizedQuery]);

  const counts = useMemo(() => {
    const acc: Record<Filter, number> = { all: 0, alias: 0, global_alias: 0, function: 0, action: 0 };
    for (const command of matches) {
      if (category !== 'all' && command.category !== category) continue;
      acc.all += 1;
      acc[command.type] += 1;
    }
    return acc;
  }, [category, matches]);

  const categoryCounts = useMemo(() => {
    const acc: Record<string, number> = { all: 0 };
    for (const command of matches) {
      if (filter !== 'all' && command.type !== filter) continue;
      acc.all += 1;
      if (command.category) acc[command.category] = (acc[command.category] ?? 0) + 1;
    }
    return acc;
  }, [filter, matches]);

  const categorySelectItems = [
    { value: 'all', label: `All categories (${categoryCounts.all})` },
    ...availableCategories.map((cat) => ({
      value: cat,
      label: `${categoryLabel(cat)} (${categoryCounts[cat] ?? 0})`,
    })),
  ];

  const filters: Array<{ key: Filter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    ...(Object.keys(typeLabels) as ShellCommand['type'][]).map((key) => ({ key, label: typeLabels[key][1], count: counts[key] })),
  ];

  // Phones choose the type from a select beside the category select, keeping
  // both filters on one row instead of a two-column grid of five buttons.
  const typeSelectItems = filters.map((item) => ({
    value: item.key,
    label: `${item.key === 'all' ? 'All types' : item.label} (${item.count})`,
  }));

  // The chip that the user activated goes away, so the search field gets the focus.
  const removeFilter = (patch: Partial<State>) => {
    update(patch);
    searchRef.current?.focus();
  };
  const clearSearch = () => removeFilter(initialState);

  const resultCount = `${filteredCommands.length} result${filteredCommands.length === 1 ? '' : 's'}`;
  const spokenCount = useDelayedText(resultCount);
  const hasActiveFilters = query.trim().length > 0 || filter !== 'all' || category !== 'all';

  return (
    <section
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 motion-safe:animate-in motion-safe:fade-in"
      aria-label="Command search and results"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5" data-list-controls>
        <p role="status" className="sr-only">{spokenCount}</p>
        <label htmlFor="command-search" className="sr-only">
          Search commands
        </label>
        <InputGroup className="h-12">
          <InputGroupAddon align="inline-start">
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            ref={searchRef}
            id="command-search"
            name="command-search"
            type="search"
            placeholder="Search commands…"
            value={query}
            onChange={(event) => update({ q: event.target.value })}
            autoComplete="off"
            spellCheck={false}
          />
          <InputGroupAddon align="inline-end" className="gap-2">
            <span className="text-sm tabular-nums" data-list-results>
              {resultCount}
            </span>
            <Kbd className="keyboard-hint hidden sm:inline-flex" aria-hidden="true">
              /
            </Kbd>
          </InputGroupAddon>
        </InputGroup>

        {/* The columns stack and the tabs wrap when enlarged text leaves too little room. */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2.5">
          <ToggleGroup
            value={[filter]}
            onValueChange={(values) => {
              const next = values[0] as Filter | undefined;
              if (next) update({ type: next });
            }}
            variant="outline"
            size="sm"
            spacing={2}
            aria-label="Filter commands by type"
            className="hidden max-w-full flex-wrap sm:flex sm:w-fit sm:gap-1"
          >
            {filters.map((item) => (
              <ToggleGroupItem
                key={item.key}
                value={item.key}
                disabled={item.count === 0 && filter !== item.key}
                aria-label={`${item.label} ${item.count} ${item.count === 1 ? 'result' : 'results'}`}
                className="h-11 w-auto items-center justify-center gap-1.5 px-3.5 aria-pressed:border-primary aria-pressed:shadow-[inset_0_-2px_0_var(--primary)] pointer-fine:h-9"
                data-command-filter={item.key}
              >
                <span data-filter-label>{item.label}</span>{' '}
                <span className="text-xs text-muted-foreground tabular-nums">{item.count}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="min-w-0 sm:hidden">
            <Select
              name="command-type"
              value={filter}
              onValueChange={(value) => {
                if (value) update({ type: value as Filter });
              }}
              items={typeSelectItems}
            >
              <SelectTrigger className="w-full data-[size=default]:h-11 text-xs" aria-label="Filter commands by type">
                <ListFilterIcon className="text-muted-foreground size-3.5" aria-hidden="true" />
                <SelectValue>{(value: Filter) => (value === 'all' ? 'All types' : filters.find((item) => item.key === value)?.label)}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start">
                <SelectGroup>
                  <SelectLabel>Command types</SelectLabel>
                  {typeSelectItems.map((item) => (
                    <SelectItem
                      key={item.value}
                      value={item.value}
                      disabled={counts[item.value] === 0 && filter !== item.value}
                    >
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 max-w-full sm:w-64">
            <Select
              name="command-category"
              value={category}
              onValueChange={(value) => {
                if (value) update({ cat: value });
              }}
              items={categorySelectItems}
            >
              <SelectTrigger
                className="w-full data-[size=default]:h-11 sm:pointer-fine:data-[size=default]:h-9 text-xs sm:text-sm"
                aria-label="Filter commands by category"
              >
                <CategoryIcon category={category} className="text-muted-foreground size-3.5" />
                <SelectValue>
                  {(value: string) => {
                    const label = value === 'all' ? 'All categories' : categoryLabel(value);
                    // Phones show the label alone so the half-width trigger never clips; counts stay in the options.
                    return <><span className="truncate sm:hidden">{label}</span><span className="hidden sm:inline">{label} ({categoryCounts[value] ?? 0})</span></>;
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                <SelectGroup>
                  <SelectLabel>Command categories</SelectLabel>
                  {categorySelectItems.map((item) => (
                    <SelectItem
                      key={item.value}
                      value={item.value}
                      disabled={!categoryCounts[item.value] && category !== item.value}
                    >
                      <CategoryIcon category={item.value} className="text-muted-foreground size-3.5" />
                      <span className="flex-1">{item.label}</span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-muted-foreground">
            <span className="hidden font-medium text-foreground sm:inline">Active filters:</span>
            {query.trim() && <RemovableFilter label={`Search: “${query.trim()}”`} onRemove={() => removeFilter({ q: '' })} />}
            {filter !== 'all' && <RemovableFilter label={`Type: ${typeLabels[filter][1]}`} onRemove={() => removeFilter({ type: 'all' })} />}
            {category !== 'all' && <RemovableFilter label={`Category: ${categoryLabel(category)}`} onRemove={() => removeFilter({ cat: 'all' })} />}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={clearSearch}
              className="h-11 px-3 text-xs text-muted-foreground hover:text-foreground sm:pointer-fine:h-6 sm:pointer-fine:px-2"
            >
              Reset all
            </Button>
          </div>
        )}
      </div>

      {filteredCommands.length === 0 ? (
        <Empty className="min-h-52 gap-3 border p-5">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              <h2>No command matches</h2>
            </EmptyTitle>
            <EmptyDescription>
              {hiddenMatches > 0
                ? <>The filters hide {hiddenMatches} {hiddenMatches === 1 ? 'command that matches' : 'commands that match'} “{query.trim()}”.</>
                : <>{query.trim() ? <>There is no result for “{query.trim()}”.</> : 'There is no result for the selected filters.'} Clear
                  the search and the filters to see all commands.</>}
              {query.trim() && (
                <>
                  {' '}You can also search for the same text <a href={`/docs/?q=${encodeURIComponent(query.trim())}`}>in the Guide</a>
                  {' '}or <a href={`/tips/?q=${encodeURIComponent(query.trim())}`}>in the tips</a>.
                </>
              )}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {hiddenMatches > 0 && (
              <Button type="button" onClick={() => removeFilter({ type: 'all', cat: 'all' })}>
                Search all commands
              </Button>
            )}
            {suggestion && (
              <p className="text-sm text-muted-foreground">
                Did you mean{' '}
                <Button
                  type="button"
                  variant="link"
                  className="h-auto min-h-11 p-0 text-sm sm:pointer-fine:min-h-0"
                  onClick={() => {
                    update({ q: suggestion });
                    searchRef.current?.focus();
                  }}
                >
                  “{suggestion}”
                </Button>
                ?
              </p>
            )}
            <Button type="button" variant="outline" onClick={clearSearch}>
              <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
              Clear the search
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Accordion
          value={expanded}
          onValueChange={(values, { event }) => {
            const row = event.target instanceof Element && event.target.closest('[data-command]');
            selected.current = row ? { row, top: row.getBoundingClientRect().top } : null;
            update({ command: values[0] ?? '' });
          }}
          hiddenUntilFound
          className="@container border-y"
          data-list-results
        >
          {filteredCommands.map((command) => {
            const detailsMatches = matchingDetailSections(command, query);
            return (
              <AccordionItem key={commandId(command)} value={commandId(command)} data-command={command.name} className="scroll-mt-32">
                <div className="flex items-start gap-1 sm:gap-2 [&>h2]:min-w-0 [&>h2]:flex-1">
                  <AccordionTrigger headingLevel={2} className="gap-2 py-3 hover:no-underline sm:py-3.5 [&_[data-slot=accordion-trigger-icon]]:mt-1.5">
                    {/* One row of columns on wide screens, so names, descriptions and categories each line up. */}
                    <span className="command-row">
                      <span translate="no" className="command-row-name">{highlightText(commandLabel(command), query)}</span>
                      <span className="command-row-meta">
                        {command.category && <CategoryBadge category={command.category} />}
                        <Badge variant="plain">{typeLabels[command.type][0]}</Badge>
                        {detailsMatches.length > 0 && <Badge variant="outline" className="h-auto max-w-full shrink justify-start whitespace-normal">Match: {detailsMatches.join(', ')}</Badge>}
                      </span>
                      {command.description && (
                        <span className="command-row-text">{highlightText(command.description, query)}</span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <a
                    className="command-reference-link"
                    href={commandHref(command)}
                    aria-label={`Details for ${commandLabel(command)}`}
                  >
                    Details
                  </a>
                </div>
                {/* Detail bodies mount on expand: keeps the static HTML and DOM
                    budget flat regardless of catalogue size. */}
                {expanded.includes(commandId(command)) && (
                  <AccordionContent className="grid gap-4 pt-2 pb-8 lg:max-w-5xl lg:pl-[15.5rem]">
                    <CommandDetails command={command} query={query} />
                  </AccordionContent>
                )}
              </AccordionItem>
            );
          })}
        </Accordion>
      )}
    </section>
  );
}
