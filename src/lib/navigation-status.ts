// Astro replaces the header on swap. Bind each update to that header so a
// late hydration or cancelled navigation can't clear the next page's status.
export function initNavigationStatus() {
  const status = () => document.querySelector<HTMLElement>('[data-navigation-status]');

  document.addEventListener('astro:before-preparation', (event) => {
    const message = status();
    if (!message || event.defaultPrevented || event.signal.aborted) return;
    const link = event.sourceElement?.closest('a');
    const label = link?.closest('[data-site-header] nav') && (link.getAttribute('aria-label') || link.textContent.trim());
    message.textContent = label ? `Loading ${label}…` : 'Loading page…';
    link?.setAttribute('aria-busy', 'true');
    event.signal.addEventListener('abort', () => {
      link?.removeAttribute('aria-busy');
      message.textContent = '';
    }, { once: true });
  });

  // A native fallback can put the outgoing page into the back/forward cache.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    document.querySelector('a[aria-busy]')?.removeAttribute('aria-busy');
    status()?.replaceChildren();
  });

  function trackSearch() {
    const message = status();
    const island = document.querySelector('[data-search-page] astro-island[ssr]');
    if (!message || !island) return;
    const loading = document.createTextNode('Loading search…');
    message.replaceChildren(loading);
    // Stop indicating activity even if the module fails to download.
    const timeout = window.setTimeout(() => loading.remove(), 15000);
    island.addEventListener('astro:hydrate', () => {
      clearTimeout(timeout);
      loading.remove();
    }, { once: true });
  }

  document.addEventListener('astro:after-swap', trackSearch);
  trackSearch();
}
