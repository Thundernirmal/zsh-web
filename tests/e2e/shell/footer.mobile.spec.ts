import { expect, test } from '@playwright/test';

test('the footer wraps its links on phones without stray separator dots', async ({ page }) => {
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto('/docs/installation/');
		const footer = page.getByRole('contentinfo');
		const rows = await footer.evaluate((element) => {
			// Each visible text fragment and link, grouped into rendered rows by its top edge.
			const pieces: { top: number; text: string }[] = [];
			const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const text = node.textContent?.trim();
				const parent = node.parentElement!;
				if (!text || parent.closest('.sr-only') || getComputedStyle(parent).display === 'none') continue;
				const range = document.createRange();
				range.selectNodeContents(node);
				for (const rect of range.getClientRects()) if (rect.width > 0) pieces.push({ top: Math.round(rect.top), text });
			}
			const byRow = new Map<number, string[]>();
			for (const piece of pieces) byRow.set(piece.top, [...(byRow.get(piece.top) ?? []), piece.text]);
			return [...byRow.values()].map((row) => row.join(' '));
		});
		expect(rows.join('\n'), `${width}px`).not.toContain('·');
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
		for (const name of ['Shell repository (opens in a new tab)', 'Get started', 'Guide', 'Troubleshooting']) {
			await expect(footer.getByRole('link', { name, exact: true })).toBeVisible();
		}
	}
});

test('footer links keep a 44px touch target on a tablet', async ({ page }) => {
	await page.setViewportSize({ width: 820, height: 1180 });
	await page.goto('/troubleshooting/');
	for (const link of await page.getByRole('contentinfo').getByRole('link').all()) {
		expect((await link.boundingBox())!.height, await link.textContent() ?? '').toBeGreaterThanOrEqual(44);
	}
});
