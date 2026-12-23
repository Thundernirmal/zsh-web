import { expect, test } from '@playwright/test';

const textSettings = {
	'the text spacing of WCAG 1.4.12': '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }',
	'text at 200%': 'html { font-size: 200% !important; }',
};

for (const route of ['/', '/get-started/', '/troubleshooting/', '/404.html']) {
	for (const [name, css] of Object.entries(textSettings)) {
		test(`${route} fits a phone with ${name}`, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.setViewportSize({ width: 320, height: 800 });
			await page.goto(route);
			await page.addStyleTag({ content: css });
			await page.evaluate(() => document.fonts.ready);
			for (const width of [320, 390]) {
				await page.setViewportSize({ width, height: 800 });
				// The page must not scroll sideways, and the full title must be in its box.
				await expect.poll(() => page.evaluate(() => {
					const title = document.querySelector('h1')!;
					const root = document.documentElement;
					return Math.max(root.scrollWidth - root.clientWidth, title.scrollWidth - title.clientWidth - 1);
				}), { message: `${width}px` }).toBeLessThanOrEqual(0);
			}
		});
	}
}

test('the home title stays on one line with the usual text spacing', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	await page.evaluate(() => document.fonts.ready);
	for (const width of [320, 390, 768, 960, 1280, 1920]) {
		await page.setViewportSize({ width, height: 800 });
		// The size of the title follows its container, which some engines measure in the next frame.
		await expect.poll(() => page.locator('h1').evaluate((element) => element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight)), { message: `${width}px` }).toBeLessThan(1.5);
	}
});

test('the home title is visible from the first frame, and the opening has one animation', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/');
	const animated = await page.locator('#home-page-header').evaluate((header) => [header, ...header.querySelectorAll('*')]
		.filter((element) => getComputedStyle(element).animationName === 'enter')
		.map((element) => ({ id: element.id, opacity: getComputedStyle(element).getPropertyValue('--tw-enter-opacity') })));
	expect(animated).toEqual([{ id: 'home-page-header', opacity: '1' }]);
});
