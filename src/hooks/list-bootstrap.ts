/**
 * An inline script for the element with `data-search-page`. It runs before the browser shows the list
 * and before the search code loads. `useListState` completes the work.
 *
 * - If the URL has a filter, the list stays hidden until the filter applies. If the search code does not
 *   load, the list shows after 15 seconds.
 * - It records the path of the page. If the user goes Back before the search code runs, that code can see
 *   that the address is for a different page.
 * - The router of Astro moves a page that the user returns to, but the page is still too short. Thus the
 *   script asks the search code to move the page again, and that code does this only for an entry that the
 *   user saw before. A movement by the user cancels it.
 */
export const listBootstrap = `(()=>{const p=document.currentScript.parentElement,u=new URLSearchParams(location.search),s=history.state;p.dataset.path=location.pathname;
p.dataset.restore='';
if(s?.list?.count||['q','type','cat'].some(k=>u.get(k))){p.dataset.listWait='';setTimeout(()=>{delete p.dataset.listWait},15000)}
for(const t of ['wheel','touchmove','keydown','pointerdown'])addEventListener(t,()=>{delete p.dataset.restore},{once:true,passive:true})})()`;
