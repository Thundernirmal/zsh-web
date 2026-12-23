import { expect, test } from '@playwright/test';

test('the setup pages link to each other, and each link in them opens a section', async ({ page, request }) => {
	const links = async (route: string) => {
		await page.goto(route);
		return page.locator('main a[href^="/"], main a[href^="#"]').evaluateAll((anchors) => anchors.map((anchor) => {
			const { pathname, hash } = new URL((anchor as HTMLAnchorElement).href);
			return pathname + hash;
		}));
	};
	const found = { start: await links('/get-started/'), help: await links('/troubleshooting/'), missing: await links('/404.html') };
	expect(found.start).toEqual(expect.arrayContaining(['/troubleshooting/', '/docs/installation/#before-you-start', '/docs/installation/#update', '/docs/installation/#remove']));
	expect(found.help).toEqual(expect.arrayContaining(['/get-started/#install', '/docs/installation/']));
	expect(found.missing).toEqual(expect.arrayContaining(['/', '/get-started/', '/troubleshooting/']));
	for (const target of new Set(Object.values(found).flat())) {
		const [path, hash] = target.split('#');
		const response = await request.get(path);
		expect(response.status(), target).toBe(200);
		if (hash) expect(await response.text(), target).toMatch(new RegExp(`\\sid="?${hash}["\\s>]`));
	}
});
