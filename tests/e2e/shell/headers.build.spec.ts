import { expect, test } from '@playwright/test';
import { readdir, readFile } from 'node:fs/promises';
import { parseHeaders, serveDist, site } from './pages-host';

const page60 = 'public, max-age=60, stale-while-revalidate=600';

test('each HTML route has one short cache rule, and hashed assets stay immutable', async () => {
	const headers = parseHeaders(await readFile('dist/_headers', 'utf8'));
	expect(headers.count).toBeLessThanOrEqual(100);
	const files = (await readdir('dist', { recursive: true })).filter((file) => file.endsWith('index.html'));
	expect(files.length).toBeGreaterThan(60);
	for (const file of files) {
		const path = `/${file.slice(0, -'index.html'.length)}`;
		expect(headers.headersFor(site + path).get('cache-control'), path).toBe(page60);
	}
	for (const file of await readdir('dist/_astro')) {
		expect(headers.headersFor(`${site}/_astro/${file}`).get('cache-control'), file).toBe('public, max-age=31536000, immutable');
	}
	expect(headers.headersFor(`${site}/docs-search.json`).get('cache-control')).toBe('public, max-age=300, stale-while-revalidate=86400');
	expect(headers.headersFor(`${site}/tips.json`).get('cache-control')).toBe('public, max-age=300, stale-while-revalidate=86400');
	expect(headers.headersFor(`${site}/`).get('link')).toMatch(/^<\/_astro\/[^>]+\.css>; rel=preload; as=style, <\/_astro\/router\.[^>]+\.js>/);
	expect(headers.headersFor(`${site}/`).get('x-frame-options')).toBe('DENY');
});

test('only the pages.dev copy and its previews tell search engines not to index', async () => {
	const headers = parseHeaders(await readFile('dist/_headers', 'utf8'));
	for (const path of ['/', '/docs/finders/', '/og-image.png']) {
		expect(headers.headersFor(site + path).get('x-robots-tag')).toBeUndefined();
		for (const host of ['zsh-web.pages.dev', 'fix-site-review.zsh-web.pages.dev', '1a2b3c4d.zsh-web.pages.dev']) {
			expect(headers.headersFor(`https://${host}${path}`).get('x-robots-tag'), host + path).toBe('noindex');
		}
	}
});

test('a different site can show the share image, but not other files', async ({ page }) => {
	const server = await serveDist();
	try {
		await page.goto('/404.html');
		const load = (path: string) => page.evaluate((src) => new Promise<number>((resolve) => {
			const image = new Image();
			image.onload = () => resolve(image.naturalWidth);
			image.onerror = () => resolve(0);
			image.src = src;
		}), server.origin.replace('127.0.0.1', 'localhost') + path);
		expect(await load('/og-image.png')).toBe(1200);
		expect(await load('/favicon.png')).toBe(0);
	} finally {
		await server.close();
	}
});

test('the 404 page has no canonical link and is not for search results', async () => {
	const notFound = await readFile('dist/404.html', 'utf8');
	expect(notFound).not.toContain('rel="canonical"');
	expect(notFound).not.toContain('og:url');
	expect(notFound).toContain('<meta name="robots" content="noindex">');
	const docs = await readFile('dist/docs/index.html', 'utf8');
	expect(docs).toContain(`<link rel="canonical" href="${site}/docs/">`);
	expect(docs).not.toContain('name="robots"');
});
