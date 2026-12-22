// Astro replaces the header on swap. Bind each update to that header so a
// late hydration or cancelled navigation can't clear the next page's status.
export function initNavigationStatus() {
  const status = () => document.querySelector<HTMLElement>('[data-navigation-status]');

  let timer: number | undefined;

  document.addEventListener('astro:before-preparation', (event) => {
    const message = status();
    if (!message || event.defaultPrevented || event.signal.aborted) return;
    const link = event.sourceElement?.closest('a');
    const label = link?.closest('[data-site-header] nav') && (link.getAttribute('aria-label') || link.textContent.trim());
    link?.setAttribute('aria-busy', 'true');
    // A fast page change replaces this header first, so it shows no line and says nothing.
    timer = window.setTimeout(() => {
      message.textContent = label ? `Wait for ${label}…` : 'Wait for the page…';
      message.dataset.line = '';
    }, 200);
    event.signal.addEventListener('abort', () => {
      clearTimeout(timer);
      link?.removeAttribute('aria-busy');
      message.textContent = '';
    }, { once: true });
  });

  // A native fallback can put the outgoing page into the back/forward cache.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    clearTimeout(timer);
    document.querySelector('a[aria-busy]')?.removeAttribute('aria-busy');
    status()?.replaceChildren();
  });

  function trackSearch() {
    const message = status();
    const island = document.querySelector('[data-search-page] astro-island[ssr]');
    if (!message || !island) return;
    const loading = document.createTextNode('Wait for the search…');
    message.replaceChildren(loading);
    // Remove the text even if the module fails to download.
    const timeout = window.setTimeout(() => loading.remove(), 15000);
    island.addEventListener('astro:hydrate', () => {
      clearTimeout(timeout);
      loading.remove();
    }, { once: true });
  }

  document.addEventListener('astro:after-swap', trackSearch);
  trackSearch();
}
