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

// On phones the view-transition snapshot covers the large viewport, including the strip
// under the collapsible URL bar, so innerHeight alone can leave a corner that snaps over.
function snapshotSize(): { width: number; height: number } {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const { width, height } = probe.getBoundingClientRect();
  probe.remove();
  return { width: Math.max(width, innerWidth), height: Math.max(height, innerHeight) };
}

let activeTransition: ViewTransition | undefined;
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
  };

  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    swap();
    // Let one frame render the new theme with transitions held off, then release them.
    requestAnimationFrame(() => requestAnimationFrame(settle));
    return;
  }

  const rect = (origin ?? document.querySelector('[data-theme-toggle]'))?.getBoundingClientRect();
  const { width, height } = snapshotSize();
  const x = rect ? rect.left + rect.width / 2 : width / 2;
  const y = rect ? rect.top + rect.height / 2 : 0;
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  // Named page regions would otherwise cross-fade on their own instead of joining the reveal.
  root.classList.add('theme-switching');
  activeTransition?.skipTransition();
  const transition = document.startViewTransition(swap);
  activeTransition = transition;
  transition.ready.then(() => {
    if (activeTransition !== transition) return;
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      {
        duration: Math.min(650, Math.max(350, 220 + radius * 0.2)),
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

let initialized = false;

export function initTheme(): void {
  if (initialized) return;
  initialized = true;

  applyTheme(currentTheme());

  // ClientRouter copies the incoming page's <html> attributes, which carry no theme.
  document.addEventListener('astro:before-swap', (event) => applyTheme(requestedTheme ?? currentTheme(), event.newDocument));

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    if (!storedTheme()) setTheme(event.matches ? 'mocha' : 'latte', null, false);
  });

  // Delegated so the toggle in each swapped-in header works without rebinding.
  document.addEventListener('click', (event) => {
    const toggle = event.target instanceof Element ? event.target.closest('[data-theme-toggle]') : null;
    if (!toggle) return;
    haptic('toggle');
    setTheme((requestedTheme ?? currentTheme()) === 'mocha' ? 'latte' : 'mocha', toggle);
  });
}
