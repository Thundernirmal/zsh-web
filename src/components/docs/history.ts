const navigationType = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
/** True when reload, Back or Forward put this entry on screen, with its own query and scroll position. */
export let restoredEntry = navigationType === 'reload' || navigationType === 'back_forward';
document.addEventListener('astro:before-preparation', (event) => { restoredEntry = event.navigationType === 'traverse'; });
