import { navigate } from 'astro:transitions/client';
import { preserveRouterState, restoredEntry } from './history';

interface Entry { title: string; topic?: string; url: string; text: string; lower: [string, string] }
let catalog: Promise<Entry[]> | undefined;
let failed = false;
let loaded = false;
let catalogUrl = '';
let lastHistoryWrite = 0;
/** Nothing typed yet: worth announcing, not worth a line of the page. */
const IDLE_STATUS = 'Search the full Guide.';

const normalize = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const resetCatalog = () => { catalog = undefined; failed = false; loaded = false; };
// Wrap matched terms in <mark>. normalize() maps characters one-to-one, so
// match offsets in the normalized text apply to the displayed text.
const highlight = (target: Element, text: string, terms: string[]) => {
  const lower = normalize(text);
  let index = 0;
  for (;;) {
    let start = -1;
    let length = 0;
    for (const term of terms) {
      const at = lower.indexOf(term, index);
      if (at >= 0 && (start < 0 || at < start)) { start = at; length = term.length; }
    }
    if (start < 0) break;
    target.append(text.slice(index, start), Object.assign(document.createElement('mark'), { textContent: text.slice(start, start + length) }));
    index = start + length;
  }
  target.append(text.slice(index));
};
document.addEventListener('astro:before-preparation', () => { if (!loaded) resetCatalog(); });
function load(url: string) {
  if (catalog) return catalog;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  const request = fetch(url, { signal: controller.signal }).then(async (response) => {
    if (!response.ok) throw new Error('Search unavailable');
    const entries = (await response.json() as Entry[]).map((entry) => ({ ...entry, lower: [normalize(`${entry.topic ?? ''} ${entry.title}`), normalize(entry.text)] as [string, string] }));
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
  let statusMessage = status.textContent ?? '';
  const listeners = new AbortController();
  // History writes can be throttled by the browser. Save every edit separately.
  // A document-level navigation can reuse Astro's index zero. Stamp an opaque
  // identity once per entry and retain it on reload/traversal instead.
  const entryKey = () => {
    const state = preserveRouterState();
    if (!state.docsQueryId) history.replaceState({ ...state, docsQueryId: Array.from(crypto.getRandomValues(new Uint32Array(4)), (word) => word.toString(16)).join('-') }, '');
    return `docs-query:${history.state.docsQueryId}`;
  };
  const remember = () => {
    try { sessionStorage.setItem(entryKey(), input.value); } catch { /* Storage may be disabled. URL flushing remains available. */ }
  };
  const syncUrl = (force = false) => {
    clearTimeout(urlTimer);
    if (!root.isConnected) return;
    const remaining = 1000 - (Date.now() - lastHistoryWrite);
    if (!force && remaining > 0) { urlTimer = setTimeout(syncUrl, remaining); return; }
    const url = new URL(location.href);
    if (input.value.trim()) url.searchParams.set('q', input.value);
    else url.searchParams.delete('q');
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
      if (!root.isConnected) return;
      if (status.textContent !== statusMessage) status.textContent = statusMessage;
      status.className = statusMessage === IDLE_STATUS ? 'sr-only' : '';
    }, 500);
  };
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a[href]')) syncUrl(true);
  }, { capture: true, signal: listeners.signal });
  document.addEventListener('docs:legacy-navigation', (event) => {
    const url = (event as CustomEvent<URL>).detail;
    if (input.value.trim()) url.searchParams.set('q', input.value);
    else url.searchParams.delete('q');
    remember();
  }, { signal: listeners.signal });
  // Traversal changes history before the old document is swapped. A pending
  // URL flush must never save the outgoing input into the destination entry.
  let leaving = false;
  document.addEventListener('astro:before-preparation', () => { leaving = true; clearTimeout(urlTimer); }, { signal: listeners.signal });
  document.addEventListener('astro:before-swap', () => {
    clearTimeout(urlTimer); clearTimeout(statusTimer); listeners.abort();
  }, { once: true, signal: listeners.signal });
  let version = 0;
  const search = async () => {
    const current = ++version;
    const query = normalize(input.value.trim());
    clear.hidden = !query;
    if (failed && query) { error.hidden = false; updateStatus('Search is not available'); return; }
    error.hidden = true;
    results.replaceChildren();
    panel.hidden = true;
    if (!query) { updateStatus(IDLE_STATUS); return; }
    if (!catalog) updateStatus('Search in progress…');
    try {
      const entries = await load(root.dataset.indexUrl!);
      if (current !== version || !root.isConnected) return;
      const terms = query.split(/\s+/);
      const matches = entries.filter((entry) => terms.every((term) => (entry.lower[0].includes(term) || entry.lower[1].includes(term))));
      matches.sort((a, b) => Number(b.lower[0].includes(query)) - Number(a.lower[0].includes(query)));
      updateStatus(matches.length ? `${matches.length} section${matches.length === 1 ? '' : 's'} found` : 'No section found. Enter a command name or different words.');
      for (const entry of matches) {
        const item = template.content.cloneNode(true) as DocumentFragment;
        const link = item.querySelector<HTMLAnchorElement>('a')!;
        link.href = entry.url;
        highlight(item.querySelector('strong')!, entry.title, terms);
        if (entry.topic) {
          const topic = document.createElement('small');
          highlight(topic, entry.topic, terms);
          link.prepend(topic);
        }
        const match = terms.map((term) => entry.lower[1].indexOf(term)).find((index) => index >= 0) ?? 0;
        const offset = Math.max(0, match - 55);
        const start = offset ? entry.text.lastIndexOf(' ', offset) + 1 : 0;
        const limit = start + 160;
        const boundary = entry.text.indexOf(' ', limit);
        const end = boundary < 0 ? entry.text.length : boundary;
        const excerpt = entry.text.slice(start, end);
        highlight(item.querySelector('span')!, `${start ? '…' : ''}${excerpt}${end < entry.text.length ? '…' : ''}`, terms);
        results.append(item);
      }
      panel.hidden = !matches.length;
    } catch {
      if (current !== version || !root.isConnected) return;
      updateStatus('Search is not available');
      error.hidden = false;
    }
  };
  input.addEventListener('input', () => { remember(); void search(); syncUrl(); });
  const reset = () => { input.value = ''; remember(); void search(); syncUrl(true); input.focus(); };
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
  // Astro decides between an in-place hash jump and a page swap by comparing
  // with its last navigated URL, which never sees the query written by
  // replaceState. Route same-page results and, during a search, section links
  // here so the origin entry always keeps its query and the section entry
  // always starts with a clear search.
  root.closest('[data-docs-layout]')?.addEventListener('click', (click) => {
    const event = click as MouseEvent;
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
    if (event.key === 'Escape') reset();
    if (event.key === 'Enter') syncUrl(true);
    if (event.key === 'ArrowDown' && !panel.hidden) { event.preventDefault(); results.querySelector('a')?.focus(); }
  });
  input.value = new URL(location.href).searchParams.get('q') ?? '';
  if (restoredEntry) {
    try { input.value = sessionStorage.getItem(entryKey()) ?? input.value; } catch { /* Storage may be disabled. */ }
  }
  const pathname = location.pathname;
  window.addEventListener('popstate', () => {
    if (pathname !== location.pathname || !history.state?.docsQueryId) return;
    try { input.value = sessionStorage.getItem(entryKey()) ?? input.value; } catch { /* Storage may be disabled. */ }
    // In the same page, the router put back the position before the results opened or closed. Put it back again.
    const { scrollY: top } = history.state;
    void search().then(() => { if (!leaving) scrollTo({ top, behavior: 'instant' }); });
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
    event.preventDefault(); input.focus();
    if (commandK) input.select();
  }
});
document.addEventListener('astro:page-load', initSearch);
initSearch();
