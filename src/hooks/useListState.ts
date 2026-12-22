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
  // shows that the user saw this entry before.
  const list = state.count === initial.count ? {} : { count: state.count };
  window.history.replaceState({ index: 0, scrollX, scrollY, ...window.history.state, list }, '', url);
}

// A browser ignores a history update while the page closes, but the code cannot see that. A reload
// directly after a change thus needs a second location for the state.
const DRAFT_KEY = 'list-draft';

function saveDraft(state: ListValues) {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify([window.location.pathname, state])); } catch { /* Storage can be disabled. */ }
}

/** The state when the page closed, if this is a reload of the same page. The draft is for one use. */
function takeDraft(): object | undefined {
  try {
    const [path, state] = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '[]') as [string?, object?];
    sessionStorage.removeItem(DRAFT_KEY);
    const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return navigation?.type === 'reload' && path === window.location.pathname ? state : undefined;
  } catch { return undefined; }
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

    const draft = takeDraft();
    const seen = Boolean(draft || window.history.state?.list);
    const values = { ...readEntry(initial), ...draft };
    // The user can type before this code runs. That text is newer than the URL.
    apply({ ...values, q: searchRef.current?.value || values.q }, !seen && !window.location.hash);
    if (page?.dataset.scroll) scrollTarget.current = poppedTop ?? Number(page.dataset.scroll);
    poppedTop = undefined;
    page?.removeAttribute('data-list-wait');
    scheduleWrite(() => writeEntry(current.current, initial));

    const onPopState = (event: PopStateEvent) => {
      cancelWrite();
      if (window.location.pathname !== path) return;
      scrollTarget.current = event.state?.scrollY;
      apply(readEntry(initial));
    };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href]')) flushWrite();
    };
    window.addEventListener('popstate', onPopState);
    const onPageHide = () => saveDraft(current.current);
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
    scheduleWrite(() => { if (window.location.pathname === path) writeEntry(current.current, initial); });
  }, [clean, initial]);

  return { state, update, arrival };
}
