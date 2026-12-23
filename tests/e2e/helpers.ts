import { expect, type Page } from '@playwright/test';

/**
 * Waits until the page's `client:visible` search island has hydrated and
 * installed its listeners. Ctrl/Cmd+K only focuses the search box, so it is
 * safe to repeat inside `expect.poll`. Never retry a state-changing action
 * (opening a select, copying, toggling) in a poll: a slow runner can let the
 * first attempt succeed after the check, and the retry then undoes it or
 * blocks on the open popup.
 */
export async function waitForSearchIsland(page: Page, timeout?: number) {
	const search = page.getByRole('searchbox');
	await expect.poll(async () => {
		await page.keyboard.press('ControlOrMeta+k');
		return search.evaluate((element) => element === document.activeElement);
	}, { timeout }).toBe(true);
}

/**
 * Waits for a `?command=` deep link to settle. The island focuses the target
 * trigger and jumps the scroll position in an animation frame after
 * hydrating, so clicking earlier can land on whatever the jump moves into
 * place. Returns the command row.
 */
export async function waitForDeepLinkedCommand(page: Page, name: string) {
	const command = page.locator(`[data-command="${name}"]`);
	await expect(command.locator('[data-slot="accordion-trigger"]')).toBeFocused();
	return command;
}

/**
 * A header link, found by its target. The label is text of the site shell, so
 * tests of other areas do not depend on it.
 */
export function headerLink(page: Page, href: string) {
	return page.locator(`[data-site-header] nav a[href="${href}"]`).filter({ visible: true });
}

/**
 * Waits until the page at `path` is in place, without a check of its text. The
 * canonical link changes together with the document on a client-side navigation,
 * so the heading cannot be the one of the previous page.
 */
export async function expectRoute(page: Page, path: string, options?: { timeout?: number }) {
	await expect(page).toHaveURL((url) => url.pathname === path, options);
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://zsh.nirmalkatariya.com${path}`, options);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Scrolls without a movement, and waits until the page has the position and its scroll event. */
export async function scrollPage(page: Page, top: number) {
	await page.evaluate(async (y) => {
		window.scrollTo({ top: y, behavior: 'instant' });
		for (let frame = 0; frame < 2; frame += 1) await new Promise(requestAnimationFrame);
	}, top);
	await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(top);
}

/** Waits for the end of a scroll by the user, and gives the position. */
export async function waitForScrollEnd(page: Page) {
	let position = -1;
	await expect.poll(async () => {
		const old = position;
		position = await page.evaluate(() => new Promise<number>((resolve) => { setTimeout(() => resolve(Math.round(scrollY)), 100); }));
		return position - old;
	}).toBe(0);
	return position;
}

/**
 * Swipes the page: a positive `distance` moves the finger up by that many px, scrolling further down
 * the page (momentum may carry it further). Chromium receives real touch events through DevTools;
 * other engines scroll instantly in animation-frame steps, which fire the same scroll events.
 */
export async function swipe(page: Page, distance: number) {
	if (page.context().browser()?.browserType().name() === 'chromium') {
		const session = await page.context().newCDPSession(page);
		const { width, height } = page.viewportSize()!;
		const x = Math.round(width / 2);
		const travel = Math.min(Math.abs(distance), height * 0.6);
		const start = distance > 0 ? height * 0.8 : height * 0.8 - travel;
		const steps = 12;
		await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: start }] });
		for (let step = 1; step <= steps; step += 1) {
			await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: start - (Math.sign(distance) * travel * step) / steps }] });
		}
		await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await session.detach();
		// Let any momentum settle.
		await page.waitForTimeout(500);
		return;
	}
	await page.evaluate(async (total) => {
		for (let step = 0; step < 12; step += 1) {
			window.scrollBy({ top: total / 12, behavior: 'instant' });
			await new Promise(requestAnimationFrame);
		}
	}, distance);
}

/** The scripts of a page that are not in the file of the router. */
export const OTHER_SCRIPTS = /\/_astro\/(Header|page|DocsLayout)[^/]*\.js/;
