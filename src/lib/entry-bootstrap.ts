export const ENTRY_KEY = 'scroll-positions';

/**
 * An inline script for the head of each page. It runs before the other code, and also if that code does not
 * load. It sets `data-restored` if the user returned to an entry. It also gives an entry its state again, if
 * the browser lost it:
 *
 * - If the state changes while the browser waits for a reload, Chromium and WebKit remove it.
 * - If the user reloads while Back waits for its page, Firefox stops that request. The router of Astro then
 *   opens the address as a new navigation, and the browser replaces the entry. Only in this case the third
 *   value is an address.
 *
 * In the two cases, the browser stays in the entry of the page directly before. Only that page closed after
 * the navigation to this document started, so its time shows that the stored state is correct. Back and
 * Forward go to a different entry, so they do not use the stored state.
 *
 * It also keeps the position of the page at the start of Back or Forward, before the router moves the page.
 * `capture` alone is not sufficient: for an event on the window, Chromium calls the listeners in the sequence
 * in which they started, and this script is the first.
 */
export const entryBootstrap = `addEventListener('popstate',()=>{window.leftPosition=scrollY},true);try{const y=performance.getEntriesByType('navigation')[0].type,m=()=>{document.documentElement.dataset.restored=''};if(y=='reload'||y=='back_forward')m();const [s,t,u]=JSON.parse(sessionStorage.getItem('${ENTRY_KEY}'));if(!history.state&&t>performance.timeOrigin&&(y=='reload'||y=='navigate'&&u==location.href)){history.replaceState(s,'');m()}}catch{}`;
