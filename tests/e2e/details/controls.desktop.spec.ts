import { expect, test, type Page } from '@playwright/test';

/** WCAG contrast of the text of an element against its own background. */
function contrast(page: Page, selector: string) {
	return page.locator(selector).first().evaluate((element) => {
		const canvas = document.createElement('canvas');
		const context = canvas.getContext('2d', { willReadFrequently: true })!;
		const luminance = (colors: string[]) => {
			context.clearRect(0, 0, 1, 1);
			for (const color of colors) {
				context.fillStyle = color;
				context.fillRect(0, 0, 1, 1);
			}
			const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
				const channel = value / 255;
				return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const page = getComputedStyle(document.body).backgroundColor;
		const { color, backgroundColor } = getComputedStyle(element);
		const [text, ground] = [luminance([page, backgroundColor, color]), luminance([page, backgroundColor])];
		return (Math.max(text, ground) + 0.05) / (Math.min(text, ground) + 0.05);
	});
}

for (const colorScheme of ['light', 'dark'] as const) {
	test(`a primary button keeps its text contrast on hover in ${colorScheme} mode`, async ({ page }) => {
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
		await page.goto('/404.html');
		const button = 'main a[href="/"]';
		await page.locator(button).hover();
		await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
		expect(await contrast(page, button)).toBeGreaterThanOrEqual(4.5);
	});
}

test('only the focused button has an outline in forced-colors mode', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await page.goto('/commands/gun/');
	const outline = (element: Element) => {
		const { outlineStyle, outlineWidth } = getComputedStyle(element);
		return outlineStyle === 'none' ? 0 : Number.parseFloat(outlineWidth);
	};
	const buttons = page.locator('main button');
	await expect(buttons.first()).toBeVisible();
	const related = page.locator('main [data-related-commands] a').first();
	const category = page.locator('main [data-command-badges] a');
	for (const control of [buttons.first(), buttons.last(), related, category]) {
		expect(await control.evaluate(outline)).toBe(0);
		await page.keyboard.press('Shift');
		await control.focus();
		expect(await control.evaluate(outline)).toBeGreaterThanOrEqual(2);
	}
});

test('a focused button has a ring in the full ring color', async ({ page }) => {
	await page.goto('/commands/gun/');
	const button = page.locator('main button').first();
	await page.keyboard.press('Shift');
	await button.focus();
	const ring = await page.evaluate(() => {
		const probe = document.body.appendChild(document.createElement('i'));
		probe.style.color = 'var(--ring)';
		return getComputedStyle(probe).color;
	});
	await expect.poll(() => button.evaluate((element) => getComputedStyle(element).boxShadow)).toContain(`${ring} 0px 0px 0px 3px`);
});

test('copy buttons stay compact with a fine pointer', async ({ page }) => {
	await page.setViewportSize({ width: 820, height: 1180 });
	await page.goto('/commands/upkg/');
	for (const button of await page.locator('main button').filter({ visible: true }).all()) {
		expect((await button.boundingBox())!.height).toBeLessThan(36);
	}
});

test('the cells of a feature row share one baseline', async ({ page }) => {
	await page.goto('/commands/upkg/');
	const row = page.locator('[data-feature-table] tbody tr', { hasText: '--only=apt,nix' });
	const baselines = await row.locator('th, td').evaluateAll((cells) => cells.map((cell) => {
		// An empty inline block stands on the baseline of the first line.
		const probe = document.createElement('span');
		probe.style.cssText = 'display:inline-block;width:0;height:0';
		(cell.querySelector('pre code > span') ?? cell).prepend(probe);
		return probe.getBoundingClientRect().bottom;
	}));
	expect(baselines).toHaveLength(3);
	expect(Math.max(...baselines) - Math.min(...baselines)).toBeLessThanOrEqual(1);
});

for (const colorScheme of ['light', 'dark'] as const) {
	test(`a space separates the ring from a primary button in ${colorScheme} mode`, async ({ page }) => {
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
		for (const [route, name] of [['/', 'Get started'], ['/404.html', 'Return home']]) {
			await page.goto(route);
			const button = page.locator('main').getByRole('link', { name, exact: true });
			await page.keyboard.press('Shift');
			await button.focus();
			const colors = await page.evaluate(() => ['--background', '--ring'].map((token) => {
				const probe = document.body.appendChild(document.createElement('i'));
				probe.style.color = `var(${token})`;
				const { color } = getComputedStyle(probe);
				probe.remove();
				return color;
			}));
			const shadow = () => button.evaluate((element) => getComputedStyle(element).boxShadow);
			await expect.poll(shadow, route).toContain(`${colors[0]} 0px 0px 0px 2px`);
			expect(await shadow(), route).toContain(`${colors[1]} 0px 0px 0px 5px`);
		}
	});
}
