import { navigate } from 'astro:transitions/client';
import { entryId, entryPosition, restoredEntry, showEntry } from '@/lib/scroll-positions';
import { highlight, indexEntry, normalize, rank, type Entry, type IndexedEntry } from './match';

let catalog: Promise<IndexedEntry[]> | undefined;
let failed = false;
let loaded = false;
let catalogUrl = '';
let lastHistoryWrite = 0;
/** Where a shortcut found the reader, so that Escape can go back there. */
let origin: { top: number; focus: Element | null } | undefined;
/** Nothing typed yet: worth announcing, not worth a line of the page. */
const IDLE_STATUS = 'Search the full Guide.';

const resetCatalog = () => { catalog = undefined; failed = false; loaded = false; };
document.addEventListener('astro:before-preparation', () => { if (!loaded) resetCatalog(); });
function load(url: string) {
  if (catalog) return catalog;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  const request = fetch(url, { signal: controller.signal }).then(async (response) => {
    if (!response.ok) throw new Error('Search unavailable');
    const entries = (await response.json() as Entry[]).map(indexEntry);
    if (catalog === request) loaded = true;
    return entries;
  }).catch((error: unknown) => { if (catalog === request) failed = true; throw error; }).finally(() => clearTimeout(timeout));
  return catalog = request;
}
function initSearch() {
  const root = document.querySelector<HTMLElement>('[data-docs-search]');
  if (!root || root.dataset.ready) return;
  if (catalogUrl !== root.dataset.indexUrl) { catalogUrl = root.dataset.indexUrl!; resetCatalog(); }
  const select = <T extends Element = HTMLElement>(selector: string) => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing guide search control: ${selector}`);
    return element;
  };
  const input = select<HTMLInputElement>('input');
  const status = select<HTMLElement>('[data-search-status]');
  const panel = select<HTMLElement>('[data-search-panel]');
  const error = select<HTMLElement>('[data-search-error]');
  const results = select<HTMLElement>('[data-search-results]');
  const clear = select<HTMLButtonElement>('[data-search-clear]');
  const template = select<HTMLTemplateElement>('template');
  const retry = select<HTMLButtonElement>('[data-search-retry]');
  const reload = select<HTMLAnchorElement>('[data-search-reload]');
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  let statusTimer: ReturnType<typeof setTimeout> | undefined;
  let statusMessage: string;
  const listeners = new AbortController();
  // History writes can be throttled by the browser. Save every edit separately.
  // The index of the router is not sufficient: a new document starts from zero again.
  const entryKey = () => `docs-query:${entryId()}`;
  const remember = () => {
    try { sessionStorage.setItem(entryKey(), input.value); } catch { /* Storage may be disabled. URL flushing remains available. */ }
  };
  const recall = () => {
    try { input.value = sessionStorage.getItem(entryKey()) ?? input.value; } catch { /* Storage may be disabled. */ }
  };
  const addQuery = (url: URL) => {
    if (input.value.trim()) url.searchParams.set('q', input.value);
    else url.searchParams.delete('q');
  };
  const syncUrl = (force = false) => {
    clearTimeout(urlTimer);
    const remaining = 1000 - (Date.now() - lastHistoryWrite);
    if (!force && remaining > 0) { urlTimer = setTimeout(syncUrl, remaining); return; }
    const url = new URL(location.href);
    addQuery(url);
    if (url.href === location.href) return;
    lastHistoryWrite = Date.now();
    try { history.replaceState(history.state, '', url); remember(); }
    catch { urlTimer = setTimeout(syncUrl, 1000); }
  };
  // Publish at a fixed cadence, rather than announce transient counts for
  // every key repeat. Identical counts cause no live-region mutation.
  const updateStatus = (message: string) => {
    statusMessage = message;
    if (statusTimer) return;
    statusTimer = setTimeout(() => {
      statusTimer = undefined;
      if (status.textContent !== statusMessage) status.textContent = statusMessage;
      status.className = statusMessage === IDLE_STATUS ? 'sr-only' : '';
    }, 500);
  };
  document.addEventListener('click', (event) => {
    origin = undefined;
    if (event.target instanceof Element && event.target.closest('a[href]')) syncUrl(true);
  }, { capture: true, signal: listeners.signal });
  document.addEventListener('docs:legacy-navigation', (event) => {
    addQuery((event as CustomEvent<URL>).detail);
    remember();
  }, { signal: listeners.signal });
  // Traversal changes history before the old document is swapped. A pending
  // URL flush must never save the outgoing input into the destination entry.
  document.addEventListener('astro:before-preparation', () => clearTimeout(urlTimer), { signal: listeners.signal });
  // Each search, and also the end of this page, makes the searches before it obsolete.
  let version = 0;
  const { pathname } = location;
  document.addEventListener('astro:before-swap', () => {
    version += 1;
    clearTimeout(urlTimer); clearTimeout(statusTimer); listeners.abort();
  }, { signal: listeners.signal });
  const search = async () => {
    const current = ++version;
    const query = normalize(input.value.trim());
    clear.hidden = !query;
    if (failed && query) { error.hidden = false; updateStatus('Search is not available'); return; }
    error.hidden = true;
    results.replaceChildren();
    panel.hidden = true;
    // The row closes together with the results. A later change would move the text again.
    if (!query) { status.className = 'sr-only'; updateStatus(IDLE_STATUS); return; }
    if (!catalog) updateStatus('Search in progress…');
    try {
      const entries = await load(root.dataset.indexUrl!);
      if (current !== version) return;
      const matches = rank(entries, query);
      updateStatus(matches.length ? `${matches.length} section${matches.length === 1 ? '' : 's'} found` : 'No section found. Enter a command name or different words.');
      for (const { entry, needles, start: match } of matches) {
        const item = template.content.cloneNode(true) as DocumentFragment;
        const link = item.querySelector<HTMLAnchorElement>('a')!;
        link.href = entry.url;
        highlight(item.querySelector('strong')!, entry.title, needles);
        if (entry.topic) {
          const topic = document.createElement('small');
          highlight(topic, entry.topic, needles);
          link.prepend(topic);
        }
        const offset = Math.max(0, match - 55);
        const start = offset ? entry.text.lastIndexOf(' ', offset) + 1 : 0;
        const limit = start + 160;
        const boundary = entry.text.indexOf(' ', limit);
        const end = boundary < 0 ? entry.text.length : boundary;
        const excerpt = entry.text.slice(start, end);
        highlight(item.querySelector('span')!, `${start ? '…' : ''}${excerpt}${end < entry.text.length ? '…' : ''}`, needles);
        results.append(item);
      }
      panel.hidden = !matches.length;
    } catch {
      if (current !== version) return;
      updateStatus('Search is not available');
      error.hidden = false;
    }
  };
  // A change by the user cancels a search that Back started. Then the page stays in its position.
  const change = () => { remember(); void search(); if (pathname === location.pathname) showEntry(); };
  input.addEventListener('input', () => { change(); syncUrl(); });
  // The keyboard of a phone hides the lower half of the screen. Put the field below the header, so that
  // results stay in view.
  input.addEventListener('focus', () => {
    if (matchMedia('(pointer: coarse), (max-height: 30rem)').matches) root.scrollIntoView({ behavior: 'instant' });
  });
  const reset = () => { input.value = ''; change(); syncUrl(true); input.focus(); };
  clear.addEventListener('click', reset);
  retry.addEventListener('click', () => { resetCatalog(); input.focus(); void search(); });
  // Arrow keys walk the results; ArrowUp from the first result or Escape returns to the field.
  results.addEventListener('keydown', (event) => {
    const links = [...results.querySelectorAll('a')];
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === 'Escape') input.focus();
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    (event.key === 'ArrowDown' ? links[index + 1] ?? links[index] : links[index - 1] ?? input).focus();
  }, { signal: listeners.signal });
  // A section entry has no query, and the entry before it has one. Astro sees
  // two pages there, and scroll-positions.ts corrects only links that keep the
  // query. Route same-page results and, during a search, section links
  // here so the origin entry always keeps its query and the section entry
  // always starts with a clear search.
  root.closest<HTMLElement>('[data-docs-layout]')?.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = new URL(link.href);
    if (target.pathname !== location.pathname) return;
    if (!results.contains(link)) {
      if (!target.hash || !input.value.trim()) return;
      target.searchParams.delete('q');
      // On a phone, Back and Forward show the page with a closed list. Close it now to agree with that position.
      link.closest('details')?.removeAttribute('open');
    }
    event.preventDefault();
    syncUrl(true);
    // Collapse the results before navigating so an in-place jump scrolls to
    // the section in its final layout. search() only updates the panel; the
    // origin entry's URL and stored query are left intact for Back.
    input.value = '';
    void search();
    void navigate(target.href).then(() => {
      // A page swap already initialized a fresh, empty search for the new entry.
      if (root.isConnected) remember();
    });
  }, { signal: listeners.signal });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const from = origin;
      origin = undefined;
      reset();
      // The shortcut moved the page to the field: go back to the text and to the control that had focus.
      if (from) {
        input.blur();
        if (from.focus instanceof HTMLElement) from.focus.focus({ preventScroll: true });
        scrollTo({ top: from.top, behavior: 'instant' });
      }
    }
    if (event.key === 'Enter') syncUrl(true);
    if (event.key === 'ArrowDown' && !panel.hidden) { event.preventDefault(); results.querySelector('a')?.focus(); }
  });
  input.value = new URL(location.href).searchParams.get('q') ?? '';
  if (restoredEntry) recall();
  addEventListener('popstate', ({ state }) => {
    if (pathname !== location.pathname) return;
    // Without a state, the event is for a new entry, and the page moves to a section. The query stays.
    if (!state) { if (history.state) remember(); return; }
    recall();
    // In the same page, the router put back the position before the results opened or closed. Put it back again.
    const id = entryId();
    const top = entryPosition();
    const current = version + 1;
    void search().then(() => {
      if (current !== version || id !== entryId()) return;
      // The position is different if the user moved the page before the results came.
      if (top === entryPosition()) scrollTo({ top, behavior: 'instant' });
      showEntry();
    });
  }, { signal: listeners.signal });
  remember();
  syncUrl();
  reload.hidden = true;
  input.disabled = false;
  root.dataset.ready = 'true';
  // Uncover the field at once; the message itself follows at the live region's own pace.
  status.className = 'sr-only';
  void search();
}
document.addEventListener('keydown', (event) => {
  const input = document.querySelector<HTMLInputElement>('[data-docs-search] input');
  const typing = event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable);
  const commandK = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
  if (input && !input.disabled && (commandK || (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey))) {
    event.preventDefault();
    // A field that is in view already does not move the page, so there is nothing to go back to.
    const { top, bottom } = input.getBoundingClientRect();
    if (top < 0 || bottom > innerHeight) origin = { top: scrollY, focus: document.activeElement };
    input.focus();
    if (commandK) input.select();
  }
});
document.addEventListener('astro:page-load', initSearch);
initSearch();
