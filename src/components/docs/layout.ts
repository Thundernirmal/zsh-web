import { navigate } from 'astro:transitions/client';
import { preserveRouterState, restoredEntry } from './history';

const hashTarget = (hash = location.hash) => {
  try { return hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null; } catch { return null; }
};
const isLegacyLink = (element: Element | null): element is HTMLAnchorElement =>
  element instanceof HTMLAnchorElement && Boolean(element.parentElement?.hasAttribute('data-legacy-links'));

// Late fonts change the height of the text above a heading after the browser scrolled to it.
// Align again when the fonts are ready, but never move a page that the reader already moved.
let touched = false;
for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) window.addEventListener(type, () => { touched = true; }, { capture: true, passive: true });
document.addEventListener('astro:before-swap', () => { touched = false; });
const alignSection = async () => {
  const target = hashTarget();
  if (!target || touched || restoredEntry || isLegacyLink(target)) return;
  let position: number;
  const align = async () => {
    // A smooth scroll that the browser started can continue for some frames. Wait for its end.
    do {
      target.scrollIntoView({ behavior: 'instant' });
      position = scrollY;
      await new Promise(requestAnimationFrame);
    } while (!touched && scrollY !== position);
  };
  await align();
  await document.fonts.ready;
  if (!touched && target.isConnected && scrollY === position!) void align();
};

const initDocs = () => {
  // This code stays in the browser after a visit to the Guide.
  if (!document.querySelector('[data-docs-layout]')) return;
  const nativeFragment = !history.state;
  preserveRouterState();
  const link = hashTarget();
  if (isLegacyLink(link)) {
    const target = new URL(link.href);
    target.search = location.search;
    document.dispatchEvent(new CustomEvent('docs:legacy-navigation', { detail: target }));
    void navigate(target.href, { history: 'replace', state: history.state }).then(alignSection);
  } else if (location.hash && nativeFragment) void navigate(location.href, { history: 'replace', state: history.state });
};

// Only content that scrolls sideways is a Tab stop, and then it needs a name.
const setTabStop = (element: HTMLElement) => {
  const set = (name: string, value: string) => {
    if (element.scrollWidth > element.clientWidth) element.setAttribute(name, value);
    else element.removeAttribute(name);
  };
  const code = element.matches('pre');
  set('tabindex', '0');
  set('aria-label', `Scrollable ${code ? 'code' : 'table'}`);
  if (code) set('role', 'group');
};
const scrollers = new ResizeObserver((entries) => { for (const { target } of entries) setTabStop(target as HTMLElement); });
const initScrollers = async () => {
  scrollers.disconnect();
  const elements = [...document.querySelectorAll<HTMLElement>('.markdown-doc :is(table, pre)')];
  elements.forEach((element) => { setTabStop(element); scrollers.observe(element); });
  // A font can change the width of the content, but not of the box that scrolls.
  await document.fonts.ready;
  elements.forEach(setTabStop);
};

const wide = matchMedia('(min-width: 1024px)');
// Mark the section at the top of the page in both outlines. At the end of the page, short sections
// cannot reach the top: there, prefer the section that the reader selected, then the last one.
const markSection = (resized = false) => {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.docs-topic-sections a, .docs-outline a')];
  if (!links.length) return;
  const line = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 33;
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
  let current = '';
  for (const { hash } of links) {
    const top = hashTarget(hash)?.getBoundingClientRect().top ?? Infinity;
    if (top > (atEnd ? innerHeight : line)) continue;
    current = hash;
    if (atEnd && top > 0 && hash === location.hash) break;
  }
  let changed = resized;
  for (const link of links) {
    if (link.hash !== current) link.removeAttribute('aria-current');
    else if (!link.hasAttribute('aria-current')) {
      link.setAttribute('aria-current', 'location');
      changed = true;
    }
  }
  if (changed) revealSection();
};
// Move only the sidebar, and only when the section changes. Thus the page stays, and a reader can scroll the sidebar.
const revealSection = () => {
  const sidebar = document.querySelector<HTMLElement>('.docs-sidebar');
  const link = sidebar?.querySelector('.docs-topic-sections [aria-current]');
  if (!wide.matches || !sidebar || !link) return;
  const box = sidebar.getBoundingClientRect();
  const { top, bottom } = link.getBoundingClientRect();
  const margin = 48;
  if (top < box.top + margin) sidebar.scrollTop += top - box.top - margin;
  else if (bottom > box.bottom - margin) sidebar.scrollTop += bottom - box.bottom + margin;
};
let frame = 0;
let resized = false;
const queueMark = (event?: Event) => {
  resized ||= event?.type === 'resize';
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    markSection(resized);
    resized = false;
  });
};
for (const type of ['scroll', 'resize']) window.addEventListener(type, queueMark, { passive: true });

document.addEventListener('focusin', (event) => {
  const link = event.target instanceof Element ? event.target.closest<HTMLElement>('.docs-topic-nav a') : null;
  // Firefox can leave a tall focused link only partially visible in a scrollport.
  if (wide.matches && link) requestAnimationFrame(() => {
    if (link === document.activeElement) link.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  });
});
const initPage = () => { initDocs(); void initScrollers(); queueMark(); };
document.addEventListener('astro:page-load', () => { initPage(); void alignSection(); });
window.addEventListener('hashchange', () => { initDocs(); queueMark(); });
initPage();
