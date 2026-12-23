import { expect, test, type Page } from '@playwright/test';

/** All controls of the site shell that are visible, and the skip link. */
const controls = '.skip-link, [data-site-header] :is(a, button), body > div > footer a, .text-link';

/** WCAG contrast of two canvas-readable colors. */
async function ringContrast(page: Page) {
	return page.evaluate(() => {
		const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		const luminance = (color: string) => {
			canvas.fillStyle = color;
			canvas.fillRect(0, 0, 1, 1);
			const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => {
				const channel = value / 255;
				return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
		};
		const resolve = (token: string) => {
			const probe = document.body.appendChild(document.createElement('i'));
			probe.style.color = `var(${token})`;
			const { color } = getComputedStyle(probe);
			probe.remove();
			return color;
		};
		const link = document.querySelector<HTMLElement>('.site-nav-link[href="/tips/"]')!;
		// The ring is the only shadow that is not transparent.
		const shadow = getComputedStyle(link).boxShadow;
		const ring = shadow.match(/(?:rgba?|oklab|oklch|color)\([^)]*\)(?= 0px 0px 0px 3px)/)?.[0] ?? 'transparent';
		return ['--background', '--card', '--surface-accent', '--terminal-background'].map((token) => {
			// Paint the surface below the ring first, so that a transparent ring shows its true color.
			const surface = resolve(token);
			canvas.fillStyle = surface;
			canvas.fillRect(0, 0, 1, 1);
			const [light, dark] = [luminance(ring), luminance(surface)].sort((a, b) => b - a);
			return { token, ratio: Math.round(((light! + 0.05) / (dark! + 0.05)) * 100) / 100 };
		});
	});
}

for (const theme of ['latte', 'mocha'] as const) {
	test(`the focus ring has a contrast of 3:1 or more in ${theme}`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
		await page.goto('/docs/');
		await page.keyboard.press('Tab');
		await page.locator('.site-nav-link[href="/tips/"]').focus();
		await page.waitForTimeout(100);
		for (const { token, ratio } of await ringContrast(page)) expect(ratio, token).toBeGreaterThanOrEqual(3);
	});
}

test('each control of the site shell has an outline in forced-colors mode only while it has focus', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await page.goto('/docs/');
	await page.keyboard.press('Tab');
	const elements = page.locator(controls).filter({ visible: true });
	const count = await elements.count();
	expect(count).toBeGreaterThan(8);
	const outline = (element: Element) => {
		const style = getComputedStyle(element);
		return { width: parseFloat(style.outlineWidth), style: style.outlineStyle };
	};
	for (let index = 0; index < count; index += 1) {
		const element = elements.nth(index);
		const name = await element.evaluate((node) => `${node.className} ${node.textContent?.trim()}`);
		await element.focus();
		const focused = await element.evaluate(outline);
		expect(focused.style, name).toBe('solid');
		expect(focused.width, name).toBeGreaterThanOrEqual(2);
		await element.blur();
		expect((await element.evaluate(outline)).style, `${name} without focus`).toBe('none');
	}
});

test('the current section shows in forced-colors mode', async ({ page }, testInfo) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await page.goto('/docs/finders/');
	const colors = await page.locator('.site-nav-underline').evaluate((line) => ({
		line: getComputedStyle(line).backgroundColor,
		header: getComputedStyle(line.closest('header')!).backgroundColor,
	}));
	expect(colors.line, testInfo.project.name).not.toBe(colors.header);
	expect(colors.line).not.toBe('rgba(0, 0, 0, 0)');
});

test('only the page of a section has aria-current="page"', async ({ page }) => {
	const current = () => page.locator('[data-site-header] .site-nav-link[aria-current]').filter({ visible: true });
	for (const [path, value] of [['/docs/', 'page'], ['/docs/finders/', 'true'], ['/commands/', 'page'], ['/commands/upkg/', 'true'], ['/tips/', 'page']] as const) {
		await page.goto(path);
		await expect(current(), path).toHaveCount(1);
		await expect(current(), path).toHaveAttribute('aria-current', value);
		await expect(current().locator('.site-nav-underline'), path).toHaveCount(1);
	}
	for (const path of ['/get-started/', '/404.html']) {
		await page.goto(path);
		await expect(current(), path).toHaveCount(0);
	}
});
