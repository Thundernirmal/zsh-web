// Astro supports custom state alongside index/scroll fields. Native fragment
// entries can have null state, so restore the last router fields before adding
// application state. A new fragment entry must not inherit a query identity.
let routerState = history.state;
const navigationType = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
/** True when reload, Back or Forward put this entry on screen, with its own query and scroll position. */
export let restoredEntry = navigationType === 'reload' || navigationType === 'back_forward';
document.addEventListener('astro:before-preparation', (event) => { restoredEntry = event.navigationType === 'traverse'; });
export function preserveRouterState() {
  if (Number.isFinite(history.state?.index)) routerState = history.state;
  else {
    routerState = { ...routerState, ...history.state, index: routerState?.index ?? 0, scrollX, scrollY, docsQueryId: undefined };
    history.replaceState(routerState, '');
  }
  return routerState;
}
