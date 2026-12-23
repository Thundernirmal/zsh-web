import { newId, showEntry } from '@/lib/scroll-positions';

// Astro supports custom state alongside its own fields. Native fragment
// entries can have null state, so restore the last router fields before adding
// application state. A new fragment entry gets its own identity, because the
// router cannot tell its position from the position of the entry before it.
let routerState = history.state;
const navigationType = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
/** True when reload, Back or Forward put this entry on screen, with its own query and scroll position. */
export let restoredEntry = navigationType === 'reload' || navigationType === 'back_forward';
document.addEventListener('astro:before-preparation', (event) => { restoredEntry = event.navigationType === 'traverse'; });
export function preserveRouterState() {
  if (history.state) routerState = history.state;
  else {
    routerState = { index: 0, ...routerState, scrollX, scrollY, docsQueryId: newId() };
    history.replaceState(routerState, '');
    showEntry();
  }
  return routerState;
}
