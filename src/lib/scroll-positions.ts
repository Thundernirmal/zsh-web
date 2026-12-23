/**
 * The scroll position of each history entry. The router of Astro has its own list of positions, but:
 * - It does not share the list. The lists and the Guide change their height after the router moved the
 *   page, so they must move it again.
 * - It writes the position of the old page into an entry if the user leaves that entry before its page
 *   opens, for example with two fast steps back.
 */
const positions = new Map<string, number>();
const KEY = 'scroll-position:';

/** The entry with its page on the screen. After Back, the history is at the next entry before its page opens. */
let shown: string | undefined;

export const newId = () => Math.random().toString(36).slice(2);

const entryId = (): string | undefined => {
  const { state } = history;
  return state?.list?.id ?? state?.docsQueryId ?? state?.entryId;
};

function record() {
  if (shown && shown === entryId()) positions.set(shown, scrollY);
}

/** Call this when the page of the current entry is complete and in its position. */
export function showEntry() {
  shown = entryId();
  record();
}

/** The position of the current entry, if the user saw it before. */
export function entryPosition(): number | undefined {
  const id = entryId() ?? '';
  if (!positions.has(id)) {
    try { return JSON.parse(sessionStorage.getItem(KEY + id)!) ?? undefined; } catch { /* Storage can be disabled. */ }
  }
  return positions.get(id);
}

export function initScrollPositions() {
  let restore = true;
  const openPage = () => {
    if (restore) scrollTo({ top: entryPosition(), behavior: 'instant' });
    // The browser can make an entry without a state. The router ignores it, so do not add a state.
    if (history.state && !entryId()) history.replaceState({ ...history.state, entryId: newId() }, '');
    // A list calls `showEntry` when all its rows are in the page.
    if (!history.state?.list) showEntry();
  };
  addEventListener('scroll', record, { passive: true });
  addEventListener('pagehide', () => {
    record();
    try { positions.forEach((top, id) => sessionStorage.setItem(KEY + id, String(top))); } catch { /* Storage can be disabled. */ }
  });
  document.addEventListener('astro:before-swap', (event) => { shown = undefined; restore = event.navigationType === 'traverse'; });
  document.addEventListener('astro:after-swap', openPage);
  openPage();
}
