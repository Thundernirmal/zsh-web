import { expect, test } from '@playwright/test';
import { expectedUnderline, expectHorizontalSlide, recordUnderlineFrames } from '../helpers';

test('the header underline marks only the current section and slides to the next one', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/docs/');
	const header = page.locator('[data-site-header]');
	const docs = header.getByRole('link', { name: 'Docs', exact: true });
	const commands = header.getByRole('link', { name: 'Commands', exact: true });
	const color = (link: typeof docs) => link.evaluate((element) => getComputedStyle(element).color);
	const accent = await page.evaluate(() => {
		const probe = document.createElement('i');
		probe.style.color = 'var(--primary)';
		document.body.append(probe);
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	});

	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
	// The crisp 2px line spans the visible icon, its 6px gap and the label, ending at the last glyph.
	const line = await docs.locator('.site-nav-underline').boundingBox();
	expect(line?.height).toBe(2);
	const nav = await header.locator('nav').boundingBox();
	const docsLine = await expectedUnderline(page, 'Docs');
	expect(docsLine.iconShown).toBe(true);
	expect(Math.abs((line?.x ?? 0) - (nav?.x ?? 0) - docsLine.left)).toBeLessThan(0.5);
	expect(Math.abs((line?.width ?? 0) - docsLine.width)).toBeLessThan(0.5);
	expect(await color(docs)).toBe(accent);

	// Hover changes only the text colour: no second underline, and no accent.
	const resting = await color(commands);
	await commands.hover();
	await expect.poll(() => color(commands)).not.toBe(resting);
	expect(await color(commands)).not.toBe(accent);
	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
	await docs.hover();
	expect(await color(docs)).toBe(accent);

	// It slides horizontally inside the header, as on the blog and the portfolio, with no
	// view-transition snapshot of its own.
	const frames = await recordUnderlineFrames(page, () => commands.click());
	await expect(page.getByRole('heading', { name: 'Command Reference' })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Commands'));
	await expect(page.getByRole('heading', { name: 'Command Reference' })).toBeVisible();
	await expect(header.getByRole('link', { name: 'Commands', exact: true }).locator('.site-nav-underline')).toHaveCount(1);
	await expect(header.locator('.site-nav-underline')).toHaveCount(1);
});

test('the underline keeps spanning the visible content across resizes and rapid navigation', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 700 });
	await page.goto('/docs/finders/');
	const header = page.locator('[data-site-header]');
	const line = header.locator('.site-nav-underline');
	const geometry = () => line.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const headerBox = element.closest('[data-site-header]')!.getBoundingClientRect();
		return { left: box.left - element.closest('nav')!.getBoundingClientRect().left, width: box.width, top: box.top - headerBox.top, bottom: headerBox.bottom - box.bottom };
	});
	// Icons shown, then crowded out at 200% text, then the phone row: always the visible content,
	// always at the same header-local height.
	const tops = new Set<number>();
	for (const [width, fontSize] of [[1024, '100%'], [700, '100%'], [1280, '200%'], [1280, '100%'], [390, '100%']] as const) {
		await page.setViewportSize({ width, height: 700 });
		await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, fontSize);
		const expected = await expectedUnderline(page, 'Docs');
		const actual = await geometry();
		expect(Math.abs(actual.left - expected.left), `${width}px at ${fontSize}`).toBeLessThan(0.5);
		expect(Math.abs(actual.width - expected.width), `${width}px at ${fontSize}`).toBeLessThan(0.5);
		expect(actual.bottom, `${width}px at ${fontSize}`).toBeGreaterThan(0);
		if (fontSize === '100%') tops.add(Math.round(actual.top));
	}
	expect([...tops]).toHaveLength(1);

	// A second navigation mid-slide continues from where the line is drawn and settles on its target.
	await page.setViewportSize({ width: 1024, height: 700 });
	const frames = await recordUnderlineFrames(page, async () => {
		await header.getByRole('link', { name: 'Commands', exact: true }).click();
		await page.waitForFunction(() => (window as unknown as { underlineRecording: { swaps: number } }).underlineRecording.swaps > 0);
		await header.getByRole('link', { name: 'Tips', exact: true }).click();
	}, { swaps: 2 });
	expect(frames.swaps).toBe(2);
	await expect(page.getByRole('heading', { name: 'Shell Tips', level: 1 })).toBeVisible();
	expectHorizontalSlide(frames, await expectedUnderline(page, 'Tips'), { monotonic: false });
	await expect(line).toHaveCount(1);
	expect(await line.evaluate((element) => element.getAnimations().length)).toBe(0);
});
