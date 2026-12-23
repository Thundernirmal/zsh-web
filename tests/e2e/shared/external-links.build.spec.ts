import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const routes = fs.readdirSync('dist', { recursive: true, encoding: 'utf8' })
	.filter((file) => file.endsWith('.html'))
	.map((file) => `/${file.split(path.sep).join('/').replace(/index\.html$/, '')}`);

test('each link to a different site opens a new tab, shows an arrow and says so', async ({ page }) => {
	expect(routes.length).toBeGreaterThan(60);
	await page.goto('/');
	const problems = await page.evaluate(async (paths) => {
		const found: string[] = [];
		await Promise.all(paths.map(async (route) => {
			const html = new DOMParser().parseFromString(await (await fetch(route)).text(), 'text/html');
			const links = [...html.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')]
				.filter((link) => ![location.host, 'zsh.nirmalkatariya.com'].includes(new URL(link.href).host));
			if (links.length < 3) found.push(`${route}: only ${links.length} outside links`);
			for (const link of links) {
				const follows = link.target === '_blank' && link.relList.contains('noopener')
					&& link.querySelectorAll('svg[aria-hidden="true"]').length === 1
					&& link.querySelector('.sr-only')?.textContent === ' (opens in a new tab)';
				if (!follows) found.push(`${route}: ${link.href}`);
			}
			// A link in the site stays in the same tab.
			for (const link of html.querySelectorAll('a[href^="/"][target], a[href^="#"][target]')) found.push(`${route}: ${link.getAttribute('href')} has a target`);
		}));
		return found;
	}, routes);
	expect(problems).toEqual([]);
});

test('the arrow of an outside link is visible and has the size of the header arrow', async ({ page }) => {
	for (const [route, selector] of [['/', '.home-offer .text-link'], ['/docs/installation/', '.markdown-doc a[target]'], ['/commands/extract/', 'main .footer-link[target]'], ['/troubleshooting/', 'main .text-link[target]']]) {
		await page.goto(route);
		const arrow = page.locator(selector).first().locator('svg');
		await expect(arrow, route).toBeVisible();
		expect((await arrow.boundingBox())!.width, route).toBe(14);
	}
});
