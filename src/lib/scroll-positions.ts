// The listeners of this file must run after those of the router, so the router must start first.
import { navigate } from 'astro:transitions/client';
import { ENTRY_KEY } from './entry-bootstrap';

/**
 * The scroll position of each history entry. The router of Astro has its own list of positions, but:
 * - It does not share the list. The lists and the Guide change their height after the router moved the
 *   page, so they must move it again.
 * - It writes the position of the old page into an entry if the user leaves that entry before its page
 *   opens, for example with two fast steps back.
 * - It ignores an entry that the browser makes, for example for a section from the address bar.
 *
 * This code starts itself. `astro.config.mjs` puts it into the same file as the router, so it operates on
 * each page with the router, and does not wait for the other code of the page.
 */
let positions = new Map<string, number>();
const MAX_POSITIONS = 100;

/** The entry with its page on the screen. After Back, the history is at the next entry before its page opens. */
let shown: string | undefined;
/** The path of the page on the screen. */
let shownPath = '';
/** The state of the last entry. It has the values that the router needs in each entry. */
let lastState: object | undefined;
/** True if the browser made the current entry, until the router opens an entry. */
export let nativeEntry = false;

export const newId = () => Math.random().toString(36).slice(2);

/** Each entry has an ID when its page is on the screen. */
export const entryId = (): string | undefined => history.state?.list?.id ?? history.state?.entryId;

/**
 * True when reload, Back or Forward put this entry on screen, with its own query and scroll position. The
 * script in `entry-bootstrap.ts` gives the value for a new document. The server code has no document.
 */
export let restoredEntry = !import.meta.env.SSR && 'restored' in document.documentElement.dataset;

/** True if the user moved the page, or used a control, after the page opened. */
export let touched = false;
/** The same, but after the last change of the entry or of the size of the window. */
let moved = false;

function load() {
  try {
    positions = new Map(JSON.parse(sessionStorage.getItem(ENTRY_KEY)!).slice(3));
  } catch { /* Storage can be disabled. */ }
}

function record() {
  if (shown && shown === entryId()) positions.set(shown, scrollY);
}

declare global {
  interface Window { leftPosition?: number }
}

/** Call this when the page of the current entry is complete and in its position. */
export function showEntry() {
  nativeEntry = !history.state;
  // An entry without an ID is new.
  if (!entryId()) history.replaceState({ ...lastState, list: undefined, ...history.state, entryId: newId() }, '');
  lastState = history.state;
  shown = entryId()!;
  // The newest entries are at the end, and only those go into the storage.
  positions.delete(shown);
  positions.set(shown, scrollY);
}

/** The position of the current entry, if the user saw it before. */
export const entryPosition = () => positions.get(entryId()!);

const restorePosition = () => scrollTo({ top: entryPosition(), behavior: 'instant' });

/** Puts the positions into the storage, and the state for `entry-bootstrap.ts`. */
function save() {
  record();
  try { sessionStorage.setItem(ENTRY_KEY, JSON.stringify([history.state, performance.timeOrigin + performance.now(), !shown && location.href, ...[...positions].slice(-MAX_POSITIONS)])); } catch { /* Storage can be disabled. */ }
}

// The build also reads this file, for the lists.
if (!import.meta.env.SSR) {
  load();
  const openPage = () => {
    shownPath = location.pathname;
    if (restoredEntry) restorePosition();
    // A list calls `showEntry` when all its rows are in the page.
    if (!history.state?.list) showEntry();
  };
  for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) addEventListener(type, () => { touched = moved = true; }, { capture: true, passive: true });
  // A different size can also move the page.
  addEventListener('resize', () => { moved = false; });
  addEventListener('scroll', () => {
    // After reload or Back, the content can wait for code or data. A movement by the user is then newer than
    // the old position.
    if (!shown && moved && location.pathname === shownPath) showEntry();
    // WebKit has no `pagehide` for a page that did not load fully.
    if (document.readyState === 'complete') record();
    else save();
  });
  addEventListener('pagehide', () => {
    save();
    // The router restores a position itself, but on a new document only after the first paint. The
    // browser is faster there, so it does the restore after a reload or Back from a different document.
    // The router sets this in `beforeunload`, but Safari on a phone does not have that event.
    history.scrollRestoration = 'auto';
  });
  // This document can come back from the cache of the browser, after other documents.
  addEventListener('pageshow', ({ persisted }) => { if (persisted) load(); });
  // The event for the last scroll of the old entry can be late, and Chromium calls the router before this
  // listener. Thus use the position that `entry-bootstrap.ts` read before the router. An event without a
  // state is for a new entry, and then the page is already in a new position.
  addEventListener('popstate', ({ state }) => {
    if (shown && state) positions.set(shown, window.leftPosition ?? scrollY);
    shown = undefined;
    moved = false;
  }, true);
  // This is after the router. A different page calls `openPage`.
  addEventListener('popstate', ({ state }) => {
    // An entry without a state can be one that the router makes at this moment. Do not change it here.
    // The lists and the Guide restore the position when their content is complete.
    if (!history.state || location.pathname !== shownPath || (state && (state.list || document.querySelector('[data-docs-layout]')))) return;
    if (state) restorePosition();
    showEntry();
  });
  // Only an entry that the browser made has no state at this time.
  addEventListener('hashchange', () => { if (!history.state) showEntry(); });
  // The lists and the Guide put a query in the URL, and the router does not know about it. It then gets the
  // same page again for a link such as "Back to top". `from` is the URL object that the router compares, so
  // correct it and start again: the router then only moves the page.
  document.addEventListener('astro:before-preparation', (event) => {
    const { from, to } = event;
    if (event.navigationType !== 'push' || !to.hash || from.pathname !== to.pathname || to.href.split('#')[0] !== location.href.split('#')[0]) return;
    from.search = to.search;
    event.preventDefault();
    event.stopImmediatePropagation();
    void navigate(to.href);
  });
  document.addEventListener('astro:before-swap', (event) => { shown = undefined; touched = moved = false; restoredEntry = event.navigationType === 'traverse'; });
  document.addEventListener('astro:after-swap', openPage);
  openPage();
}
