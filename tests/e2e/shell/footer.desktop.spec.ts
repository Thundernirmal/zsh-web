import { expect, test } from '@playwright/test';

test('footer keeps the shared "$ Back to top" convention', async ({ page }) => {
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await page.goto('/commands/');
		const backToTop = page.getByRole('contentinfo').getByRole('link', { name: 'Back to top', exact: true });
		const style = await backToTop.evaluate((element) => {
			const prompt = element.querySelector('[aria-hidden="true"]')!;
			const arrow = element.querySelector('svg')!.getBoundingClientRect();
			const probe = document.body.appendChild(Object.assign(document.createElement('span'), { style: 'color: var(--tone-green)' }));
			const green = getComputedStyle(probe).color;
			probe.remove();
			return { font: getComputedStyle(element).fontFamily, size: getComputedStyle(element).fontSize, prompt: prompt.textContent, promptGreen: getComputedStyle(prompt).color === green, arrow: [arrow.width, arrow.height] };
		});
		expect(style, colorScheme).toEqual({ font: expect.stringContaining('JetBrains Mono'), size: '14px', prompt: '$', promptGreen: true, arrow: [14, 14] });
		// The external source link trails the same 14px ArrowUpRight as the header's GitHub link.
		const source = page.getByRole('contentinfo').getByRole('link', { name: 'Shell repository (opens in a new tab)', exact: true });
		expect(await source.locator('svg').evaluate((svg) => svg.getBoundingClientRect().width)).toBe(14);
	}
});
