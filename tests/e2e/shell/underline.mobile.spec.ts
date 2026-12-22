import { expect, test } from '@playwright/test';
import { expectRoute, swipe } from '../helpers';
import { expectedUnderline, expectHorizontalSlide, recordUnderlineFrames } from './helpers';

test('the phone underline slides horizontally inside a locked header through taps, deep scroll, Back, Forward and rapid navigation', async ({ page }) => {
	await page.goto('/commands/');
	const header = page.locator('[data-site-header]');
	const link = (name: string) => header.getByRole('link', { name, exact: true });
	const commandsLine = await expectedUnderline(page, 'Commands');
	expect(commandsLine.iconShown).toBe(false);

	// A plain tap at the top of the page.
	let frames = await recordUnderlineFrames(page, () => link('Guide').tap());
	await expectRoute(page, '/docs/');
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Guide'));

	// Deep in a long page, swiped down to, an immediate tap: the header has not moved, and neither has
	// the line's height within it.
	await page.goto('/commands/');
	for (let count = 0; count < 4; count += 1) await swipe(page, 400);
	// A tap while the page still moves only stops the movement (a browser rule), so wait for its end.
	await page.evaluate(async () => {
		for (let still = 0, last = -1; still < 20; last = window.scrollY) {
			await new Promise(requestAnimationFrame);
			still = window.scrollY === last ? still + 1 : 0;
		}
	});
	expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(800);
	frames = await recordUnderlineFrames(page, () => link('Tips').tap());
	await expectRoute(page, '/tips/');
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'));

	// Back restores the deep scroll position of the reference, and Forward returns: the header stays
	// locked at the top through both transitions and the line slides back and forth inside it.
	frames = await recordUnderlineFrames(page, () => page.goBack());
	await expectRoute(page, '/commands/');
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Commands'));
	frames = await recordUnderlineFrames(page, () => page.goForward());
	await expectRoute(page, '/tips/');
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'));

	// Two taps in quick succession settle on the last one, with one line in every frame.
	await page.evaluate(() => window.scrollTo(0, 0));
	frames = await recordUnderlineFrames(page, async () => {
		await link('Guide').tap();
		await page.waitForFunction(() => (window as unknown as { underlineRecording: { swaps: number } }).underlineRecording.swaps > 0);
		await link('Tips').tap();
	}, { swaps: 2 });
	expect(frames.swaps).toBe(2);
	await expectRoute(page, '/tips/');
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'), { monotonic: false });
	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
});

test('reduced motion moves the phone underline in place without animating', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/commands/');
	const header = page.locator('[data-site-header]');
	const animated = page.evaluate(() => new Promise<number>((resolve) => {
		document.addEventListener('astro:after-swap', () => requestAnimationFrame(() => resolve(
			document.querySelector('[data-site-header] .site-nav-underline')?.getAnimations().length ?? -1,
		)), { once: true });
	}));
	await header.getByRole('link', { name: 'Guide', exact: true }).tap();
	expect(await animated).toBe(0);
	const line = await header.locator('.site-nav-underline').evaluate((element) => {
		const box = element.getBoundingClientRect();
		return { left: box.left - element.closest('nav')!.getBoundingClientRect().left, width: box.width };
	});
	const expected = await expectedUnderline(page, 'Guide');
	expect(Math.abs(line.left - expected.left)).toBeLessThan(0.5);
	expect(Math.abs(line.width - expected.width)).toBeLessThan(0.5);
});
