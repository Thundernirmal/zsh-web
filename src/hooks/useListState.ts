import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Each value goes in the URL, but `count`, the number of visible rows, goes in the history entry. */
type ListValues = { q: string; count: number };

// WebKit stops history updates after 100 calls in 10 seconds, and other browsers have a similar
// limit. Thus fast typing makes one update for each interval, and an error only makes a new try.
const WRITE_INTERVAL = 500;
const RETRY_INTERVAL = 1000;
let lastWrite = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let pending: (() => void) | undefined;

// If the user goes Back quickly, the router can write the position of the page that closes into the
// entry of the page that opens. The event still has the correct position.
let poppedTop: number | undefined;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (event) => { poppedTop = event.state?.scrollY; });
}

function cancelWrite() {
  clearTimeout(timer);
  timer = pending = undefined;
}

function flushWrite() {
  clearTimeout(timer);
  timer = undefined;
  if (!pending) return;
  lastWrite = Date.now();
  try {
    pending();
    pending = undefined;
  } catch {
    timer = setTimeout(flushWrite, RETRY_INTERVAL);
  }
}

function scheduleWrite(write: () => void) {
  pending = write;
  timer ??= setTimeout(flushWrite, Math.max(0, lastWrite + WRITE_INTERVAL - Date.now()));
}

// A draft is a state that did not get into its history entry. There are two causes:
// - The user went Back or Forward before the next update. Then the browser already shows a different
//   entry, and a page can change only the current entry.
// - The page closed. A browser then ignores an update, but the code cannot see that.
type Draft = { id?: string; path: string; state: ListValues };
const DRAFT_KEY = 'list-drafts';
const MAX_DRAFTS = 10;

const entryId = (): string | undefined => window.history.state?.list?.id;

function readDrafts(): Draft[] {
  try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '[]') as Draft[]; } catch { return []; }
}

function writeDrafts(drafts: Draft[]) {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(drafts.slice(-MAX_DRAFTS))); } catch { /* Storage can be disabled. */ }
}

function saveDraft(draft: Draft) {
  writeDrafts([...readDrafts().filter(({ id }) => id !== draft.id), draft]);
}

// WebKit can lose the ID of an entry in a reload. Then the path of the last draft must be sufficient,
// but only one time and only for the page that the user reloaded.
let reloadedPath: string | undefined;
if (typeof window !== 'undefined') {
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (navigation?.type === 'reload') reloadedPath = new URL(navigation.name).pathname;
}

/** Only `writeEntry` removes a draft: after a fast Forward, the page that closes reads it also. */
function readDraft(): ListValues | undefined {
  const id = entryId();
  const path = window.location.pathname;
  const drafts = readDrafts();
  const last = drafts.at(-1);
  const draft = id ? drafts.find((item) => item.id === id) : last?.path === path && reloadedPath === path ? last : undefined;
  reloadedPath = undefined;
  return draft?.state;
}

function readEntry<T extends ListValues>(initial: T): T {
  const params = new URLSearchParams(window.location.search);
  const values: Record<string, string | number> = { ...initial };
  for (const key of Object.keys(initial)) {
    if (key !== 'count') values[key] = params.get(key) || initial[key as keyof T] as string;
  }
  values.count = window.history.state?.list?.count ?? initial.count;
  return values as T;
}

function writeEntry<T extends ListValues>(state: T, initial: T) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(state)) {
    if (key === 'count') continue;
    if (value !== initial[key as keyof T]) url.searchParams.set(key, String(value));
    else url.searchParams.delete(key);
  }
  // The router of Astro keeps `index`, `scrollX` and `scrollY` in the same object. `list` also
  // shows that the user saw this entry before, and its ID connects the entry to a draft.
  const id = entryId() ?? Math.random().toString(36).slice(2);
  const list = state.count === initial.count ? { id } : { id, count: state.count };
  window.history.replaceState({ index: 0, scrollX, scrollY, ...window.history.state, list }, '', url);
  writeDrafts(readDrafts().filter((draft) => draft.id !== id));
}

/**
 * The state of a list page, shared by the commands and the tips. It comes from the URL, the history
 * entry and the text in the field, and each change goes back to the first two. The inline script in
 * `list-bootstrap.ts` hides the list and records the scroll position before this code loads.
 *
 * `clean` corrects a state. It gets the previous state for a change by the user, and no previous
 * state when the values come from the URL. `arrival` is the first state of a new visit. It is not set
 * for a reload, Back, Forward or a link to an anchor, because those keep their own position.
 */
export function useListState<T extends ListValues>(
  initial: T,
  clean: (next: T, previous?: T) => T,
  searchRef: RefObject<HTMLInputElement | null>,
) {
  const [{ state, arrival }, setView] = useState<{ state: T; arrival?: T }>({ state: initial });
  const current = useRef(state);
  const scrollTarget = useRef<number | undefined>(undefined);
  const changedEntry = useRef<string | undefined>(undefined);

  // This effect must stay before the next one: it runs after the restored rows are in the page.
  useLayoutEffect(() => {
    const top = scrollTarget.current;
    if (top === undefined) return;
    scrollTarget.current = undefined;
    const move = () => window.scrollTo({ top, behavior: 'instant' });
    move();
    // If a smooth scroll of the router is in progress, Chromium adds its last step to the new
    // position. The second call removes that step.
    requestAnimationFrame(move);
    // The entry can have the position of the page before it had all its rows. A reload would use it.
    try { window.history.replaceState({ ...window.history.state, scrollX, scrollY }, ''); } catch { /* The router writes it later. */ }
  }, [state]);

  useLayoutEffect(() => {
    const page = searchRef.current?.closest<HTMLElement>('[data-search-page]');
    const path = window.location.pathname;
    // The user left before this code ran. The address and its position are for the page that opens.
    if (page?.dataset.path && page.dataset.path !== path) return;
    const apply = (values: T, isNew = false) => {
      current.current = clean(values);
      setView({ state: current.current, arrival: isNew ? current.current : undefined });
    };

    const draft = readDraft();
    const seen = Boolean(draft || window.history.state?.list);
    const values = { ...readEntry(initial), ...draft };
    // The user can type before this code runs. That text is newer than the URL.
    apply({ ...values, q: searchRef.current?.value || values.q }, !seen && !window.location.hash);
    if (page?.dataset.scroll) scrollTarget.current = poppedTop ?? Number(page.dataset.scroll);
    poppedTop = undefined;
    page?.removeAttribute('data-list-wait');
    scheduleWrite(() => writeEntry(current.current, initial));
    // The entry must have its ID before the user can change the list.
    flushWrite();

    const onPopState = (event: PopStateEvent) => {
      if (pending && changedEntry.current) saveDraft({ id: changedEntry.current, path, state: current.current });
      cancelWrite();
      if (window.location.pathname !== path) return;
      scrollTarget.current = event.state?.scrollY;
      const entryDraft = readDraft();
      apply({ ...readEntry(initial), ...entryDraft });
      if (entryDraft) scheduleWrite(() => writeEntry(current.current, initial));
    };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href]')) flushWrite();
    };
    window.addEventListener('popstate', onPopState);
    const onPageHide = () => saveDraft({ id: entryId(), path, state: current.current });
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('click', onClick, true);
    return () => {
      cancelWrite();
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('click', onClick, true);
    };
  }, [clean, initial, searchRef]);

  const update = useCallback((patch: Partial<T>) => {
    const next = clean({ ...current.current, ...patch }, current.current);
    current.current = next;
    setView((view) => ({ ...view, state: next }));
    const path = window.location.pathname;
    changedEntry.current = entryId();
    scheduleWrite(() => { if (window.location.pathname === path) writeEntry(current.current, initial); });
  }, [clean, initial]);

  return { state, update, arrival };
}
