/**
 * The scroll position of each history entry. The router of Astro has its own list of positions, but:
 * - It does not share the list. The lists and the Guide change their height after the router moved the
 *   page, so they must move it again.
 * - It writes the position of the old page into an entry if the user leaves that entry before its page
 *   opens, for example with two fast steps back.
 * - It ignores an entry that the browser makes, for example for a section from the address bar.
 */
let positions = new Map<string, number>();
const KEY = 'scroll-positions';
const MAX_POSITIONS = 100;

/** The entry with its page on the screen. After Back, the history is at the next entry before its page opens. */
let shown: string | undefined;
let shownPath = '';
/** The state of the last entry. It has the values that the router needs in each entry. */
let lastState = {};
/** True if the browser made the current entry, until the router opens an entry. */
export let nativeEntry = false;

const navigationType = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
/** True when reload, Back or Forward put this entry on screen, with its own query and scroll position. */
export let restoredEntry = navigationType === 'reload' || navigationType === 'back_forward';

export const newId = () => Math.random().toString(36).slice(2);

/** Each entry has an ID when its page is on the screen. */
export const entryId = (): string | undefined => history.state?.list?.id ?? history.state?.entryId;

function load() {
  try {
    const [state, time, ...entries] = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    positions = new Map(entries);
    // If the state of an entry changes while the browser waits for a reload, Chromium and WebKit remove
    // the state. A reload stays in the same entry, so the state of the page directly before is correct.
    // Only that page closed after the navigation to this document started.
    if (navigationType === 'reload' && !entryId() && time > performance.timeOrigin) history.replaceState({ ...state, ...history.state }, '');
  } catch { /* Storage can be disabled. */ }
}

function record() {
  if (shown && shown === entryId()) positions.set(shown, scrollY);
}

/** Call this when the page of the current entry is complete and in its position. */
export function showEntry() {
  nativeEntry = !history.state;
  // An entry without an ID is new.
  if (!entryId()) history.replaceState({ ...(history.state ?? { ...lastState, list: undefined }), entryId: newId() }, '');
  lastState = history.state;
  shown = entryId()!;
  shownPath = location.pathname;
  // The newest entries are at the end, and only those go into the storage.
  positions.delete(shown);
  record();
}

/** The position of the current entry, if the user saw it before. */
export const entryPosition = () => positions.get(entryId()!);

const restorePosition = () => scrollTo({ top: entryPosition(), behavior: 'instant' });

export function initScrollPositions() {
  const openPage = () => {
    if (restoredEntry) restorePosition();
    // A list calls `showEntry` when all its rows are in the page.
    if (!history.state?.list) showEntry();
  };
  addEventListener('scroll', record);
  addEventListener('pagehide', () => {
    record();
    // The router restores a position itself, but on a new document only after the first paint. The
    // browser is faster there, so it does the restore after a reload or Back from a different document.
    // The router sets this in `beforeunload`, but Safari on a phone does not have that event.
    history.scrollRestoration = 'auto';
    try { sessionStorage.setItem(KEY, JSON.stringify([history.state, performance.timeOrigin + performance.now(), ...[...positions].slice(-MAX_POSITIONS)])); } catch { /* Storage can be disabled. */ }
  });
  // This document can come back from the cache of the browser, after other documents.
  addEventListener('pageshow', ({ persisted }) => { if (persisted) load(); });
  // `capture` puts this before the router, so the page is still in the position of the old entry. The
  // event for its last scroll can be late. An event without a state is for a new entry, and then the
  // page is already in a new position.
  addEventListener('popstate', ({ state }) => {
    if (shown && state) positions.set(shown, scrollY);
    shown = undefined;
  }, true);
  // This is after the router. A different page calls `openPage`.
  addEventListener('popstate', ({ state }) => {
    // An entry without a state can be one that the router makes at this moment. Do not change it here.
    if (!history.state || location.pathname !== shownPath) return;
    if (state) {
      // These two restore the position when their content is complete.
      if (state.list || document.querySelector('[data-docs-layout]')) return;
      restorePosition();
    }
    showEntry();
  });
  // Only an entry that the browser made has no state at this time.
  addEventListener('hashchange', () => { if (!history.state) showEntry(); });
  document.addEventListener('astro:before-swap', (event) => { shown = undefined; restoredEntry = event.navigationType === 'traverse'; });
  document.addEventListener('astro:after-swap', openPage);
  load();
  openPage();
}
