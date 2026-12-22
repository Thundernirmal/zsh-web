/**
 * Scroll reveals as on nirmalkatariya.com: content is always visible, and a block that comes
 * near the bottom of the viewport settles in with a short, subtle lift. A block that is already
 * in the viewport, holds focus, or is under reduced motion never animates, because the first
 * frame would make visible content dim again.
 * The Web Animations API keeps this to one compositor animation per block, with no attribute
 * or selector state for the style engine to track.
 */
const targets = '.home-section > *, .docs-topic-card, .docs-pagination a';

let observer: IntersectionObserver | undefined;

export function initReveal(): void {
  observer?.disconnect();
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const reveal = new IntersectionObserver((entries) => {
    let index = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const element = entry.target as HTMLElement;
      reveal.unobserve(element);
      if (entry.boundingClientRect.top < innerHeight || element.matches(':focus-within')) continue;
      element.animate([{ opacity: 0.65, transform: 'translateY(7px)' }, {}], {
        duration: 340,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        // Siblings arriving together cascade, briefly.
        delay: Math.min(index++, 2) * 35,
        fill: 'backwards',
      });
    }
  }, { rootMargin: '0px 0px 64px' });
  document.querySelectorAll(targets).forEach((element) => reveal.observe(element));
  observer = reveal;
}
