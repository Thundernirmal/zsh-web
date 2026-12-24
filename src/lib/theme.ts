/**
 * Catppuccin theme state, shared with nirmalkatariya.com's conventions: `data-theme`
 * on <html> is "latte" or "mocha", and an explicit choice is stored under the
 * "theme" localStorage key. The inline script in Layout.astro applies it before
 * first paint; this module keeps it applied across client-side navigation, follows
 * live system changes while no choice is stored, and drives the header toggle.
 */
import { haptic } from '@/lib/haptics';

type Theme = 'latte' | 'mocha';

const themeColors: Record<Theme, string> = { latte: '#eff1f5', mocha: '#1e1e2e' };
const root = document.documentElement;

function currentTheme(): Theme {
  return root.dataset.theme === 'latte' ? 'latte' : 'mocha';
}

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem('theme');
    return value === 'latte' || value === 'mocha' ? value : null;
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme, doc: Document = document): void {
  doc.documentElement.dataset.theme = theme;
  for (const meta of doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = themeColors[theme];
  for (const toggle of doc.querySelectorAll('[data-theme-toggle]')) {
    toggle.setAttribute('aria-pressed', String(theme === 'mocha'));
    // The icon shows the current theme; the tooltip says what a click does.
    toggle.setAttribute('title', theme === 'mocha' ? 'Switch to light theme' : 'Switch to dark theme');
  }
}

// The height of the page area without the address bar of a phone. The snapshot of a view transition
// has this height, also while the bar shows.
function largeViewportHeight(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const { height } = probe.getBoundingClientRect();
  probe.remove();
  return height;
}

// While a view transition runs and the address bar shows, Chrome on Android puts sticky elements too
// high by the height of the bar, and the header goes off the screen. Thus these elements are relative
// and keep their position until the reveal ends. A scroll would move them, thus it ends the reveal.
const stickyParts = '.site-header, .docs-sidebar, .command-card';
let heldParts: HTMLElement[] = [];

function holdStickyParts(): void {
  const parts = [...document.querySelectorAll<HTMLElement>(stickyParts)]
    .filter((part) => getComputedStyle(part).position === 'sticky')
    .map((part) => ({ part, top: part.getBoundingClientRect().top }));
  if (!parts.length) return;
  for (const { part } of parts) Object.assign(part.style, { position: 'relative', top: '0px' });
  for (const { part, top } of parts) part.style.top = `${top - part.getBoundingClientRect().top}px`;
  heldParts = parts.map(({ part }) => part);
  addEventListener('scroll', endReveal, { once: true });
}

function releaseStickyParts(): void {
  removeEventListener('scroll', endReveal);
  for (const part of heldParts) Object.assign(part.style, { position: '', top: '' });
  heldParts = [];
}

function endReveal(): void {
  activeTransition?.skipTransition();
}

let activeTransition: ViewTransition | undefined;
let pageTransition: ViewTransition | undefined;
let requestedTheme: Theme | undefined;

/**
 * Swaps the theme with nirmalkatariya.com's circular reveal, centred on the toggle.
 * A second switch during a reveal skips the first, so rapid toggles always end on the
 * last choice. System changes pass persist=false so they never become a stored choice.
 */
function setTheme(theme: Theme, origin: Element | null, persist = true): void {
  if (persist) {
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // Storage can be blocked; the choice still applies to this page view.
    }
  }
  if (theme === currentTheme() && !activeTransition) return applyTheme(theme);
  requestedTheme = theme;

  // Colour transitions would otherwise all start at once and repaint every frame under the reveal.
  const swap = () => {
    if (theme !== requestedTheme) return;
    root.classList.add('theme-switching');
    applyTheme(theme);
  };
  const settle = () => {
    if (theme !== requestedTheme) return;
    requestedTheme = undefined;
    root.classList.remove('theme-switching');
    releaseStickyParts();
  };

  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    swap();
    // Let one frame render the new theme with transitions held off, then release them.
    requestAnimationFrame(() => requestAnimationFrame(settle));
    return;
  }

  const rect = (origin ?? document.querySelector('[data-theme-toggle]'))?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : 0;
  // The two heights are different only while an address bar shows.
  if (largeViewportHeight() > innerHeight + 1) holdStickyParts();
  // Named page regions would otherwise cross-fade on their own instead of joining the reveal.
  root.classList.add('theme-switching');
  activeTransition?.skipTransition();
  const transition = document.startViewTransition(swap);
  activeTransition = transition;
  transition.ready.then(() => {
    if (activeTransition !== transition) return;
    root.animate(
      // 142% of the reference radius is the diagonal of the snapshot, so the circle covers all of it,
      // also the area under the URL bar of a phone.
      { clipPath: [`circle(0% at ${x}px ${y}px)`, `circle(142% at ${x}px ${y}px)`] },
      {
        duration: Math.min(650, 220 + Math.hypot(innerWidth, innerHeight) * 0.2),
        // Ease-out sine: moving from the first frame and slowing evenly.
        easing: 'cubic-bezier(0.61, 1, 0.88, 1)',
        pseudoElement: '::view-transition-new(root)',
      },
    );
  }, () => {}); // Superseded transitions reject ready.
  transition.finished.finally(() => {
    if (activeTransition !== transition) return;
    activeTransition = undefined;
    settle();
  });
}

export function initTheme(): void {
  applyTheme(currentTheme());

  // ClientRouter copies the incoming page's <html> attributes, which carry no theme.
  document.addEventListener('astro:before-swap', (event) => {
    pageTransition = event.viewTransition;
    // A skipped transition rejects this promise, and the browser then reports an error.
    pageTransition.ready?.catch(() => {});
    applyTheme(requestedTheme ?? currentTheme(), event.newDocument);
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    if (!storedTheme()) setTheme(event.matches ? 'mocha' : 'latte', null, false);
  });

  // A choice in one tab applies to all open tabs.
  addEventListener('storage', ({ key }) => {
    const theme = storedTheme();
    if (key === 'theme' && theme) setTheme(theme, null, false);
  });

  // During a view transition, its snapshots cover the page, and <html> gets each click. Stop the
  // transition when the button goes down. Then send the click to the element at that position. The
  // snapshots can stay for a moment, thus wait for the end if there is no such element.
  const transitions = () => [activeTransition, pageTransition];
  document.addEventListener('pointerdown', ({ target }) => {
    if (target === root) transitions().forEach((transition) => transition?.skipTransition());
  });

  // Delegated so the toggle in each swapped-in header works without rebinding.
  document.addEventListener('click', (event) => {
    if (event.target === root && event.isTrusted) {
      const send = () => {
        const element = document.elementFromPoint(event.clientX, event.clientY);
        if (element === root) return false;
        element?.dispatchEvent(new MouseEvent('click', event));
        return true;
      };
      if (!send()) Promise.allSettled(transitions().map((transition) => transition?.finished)).then(send);
      return;
    }
    const toggle = event.target instanceof Element ? event.target.closest('[data-theme-toggle]') : null;
    if (!toggle) return;
    haptic('toggle');
    setTheme((requestedTheme ?? currentTheme()) === 'mocha' ? 'latte' : 'mocha', toggle);
  });
}
