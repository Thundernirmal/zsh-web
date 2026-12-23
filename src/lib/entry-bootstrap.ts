export const ENTRY_KEY = 'scroll-positions';

/**
 * An inline script for the head of each page. It gives a history entry its state again, if the browser
 * lost it. It runs before the other code, and also if that code does not load.
 *
 * - If the state changes while the browser waits for a reload, Chromium and WebKit remove it.
 * - If the user reloads while Back waits for its page, Firefox stops that request. The router of Astro then
 *   opens the address, and the browser replaces the entry. Only in this case the third value is an address.
 *
 * In the two cases, the browser stays in the entry of the page directly before. Only that page closed after
 * the navigation to this document started, so its time shows that the stored state is correct.
 */
export const entryBootstrap = `try{const [s,t,u]=JSON.parse(sessionStorage.getItem('${ENTRY_KEY}'));if(!history.state&&t>performance.timeOrigin&&(u===location.href||performance.getEntriesByType('navigation')[0].type=='reload'))history.replaceState(s,'')}catch{}`;
