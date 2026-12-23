import { expect, test } from '@playwright/test';

interface Frame {
	position: string;
	top: number;
	height: number;
	scroll: number;
	content: number;
}

// Chrome on Android can move a sticky element out of view during a view transition, if the address bar
// shows. No browser here has such a bar. Thus this test makes sure that the header is fixed in each
// frame of the reveal, and that the page below it does not move.
for (const route of ['/', '/docs/packages/']) {
	test(`the header stays in place while the theme changes on a scrolled page: ${route}`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await page.goto(route);
		test.skip(!(await page.evaluate(() => 'startViewTransition' in document)), 'This browser has no view transitions.');
		// The content of the home page moves up while it enters.
		await page.evaluate(async () => {
			await document.fonts.ready;
			await Promise.all(document.getAnimations().filter((animation) => (animation as CSSAnimation).animationName === 'enter').map((animation) => animation.finished));
		});
		await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'instant' }));
		await expect.poll(() => page.evaluate(() => scrollY)).toBe(700);
		const box = (await page.locator('[data-theme-toggle]').boundingBox())!;

		for (const theme of ['mocha', 'latte']) {
			const before = await page.evaluate(() => {
				const read = () => {
					const header = document.querySelector('[data-site-header]')!;
					const { top, height } = header.getBoundingClientRect();
					return { position: getComputedStyle(header).position, top, height, scroll: scrollY, content: document.querySelector('main > *')!.getBoundingClientRect().top };
				};
				const store = window as unknown as { frames: ReturnType<typeof read>[] };
				store.frames = [];
				const start = document.documentElement.dataset.theme;
				const sample = () => {
					const switching = document.documentElement.classList.contains('theme-switching');
					if (switching) store.frames.push(read());
					if (switching || document.documentElement.dataset.theme === start) requestAnimationFrame(sample);
				};
				requestAnimationFrame(sample);
				return read();
			});
			expect(before).toMatchObject({ position: 'sticky', top: 0 });
			await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
			await expect(page.locator('html')).not.toHaveClass(/theme-switching/);

			const frames = await page.evaluate(() => (window as unknown as { frames: Frame[] }).frames);
			expect(frames.length).toBeGreaterThan(2);
			for (const frame of frames) {
				expect(frame).toMatchObject({ position: 'fixed', top: 0, height: before.height, scroll: before.scroll });
				expect(Math.abs(frame.content - before.content)).toBeLessThan(0.5);
			}
			expect(await page.locator('[data-site-header]').evaluate((header) => getComputedStyle(header).position)).toBe('sticky');
			expect(await page.evaluate(() => scrollY)).toBe(before.scroll);
		}
	});
}
