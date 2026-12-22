import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';

export const site = 'https://zsh.nirmalkatariya.com';

/**
 * Applies _headers as Cloudflare Pages does (workers-sdk, pages-shared/asset-server/handler.ts):
 * the last rule for one path replaces an earlier rule for the same path, "!" removes a header, and
 * the values of all rules that match are joined.
 */
export function parseHeaders(source: string) {
	const rules = new Map<string, { set: [string, string][]; unset: string[] }>();
	let rule: { set: [string, string][]; unset: string[] } | undefined;
	for (const line of source.split('\n').map((text) => text.trim())) {
		if (!line || line.startsWith('#')) continue;
		if (/^(\/|https:\/\/)/.test(line)) rules.set(line, (rule = { set: [], unset: [] }));
		else if (line.startsWith('! ')) rule!.unset.push(line.slice(2).toLowerCase());
		else rule!.set.push([line.slice(0, line.indexOf(':')).toLowerCase(), line.slice(line.indexOf(':') + 1).trim()]);
	}
	// "*" matches all characters, and a placeholder stops at "." or "/" in a host.
	const pattern = (path: string) => new RegExp(`^${path.split('*').map((part) => part.split(/:[A-Za-z]\w*/).map((text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/.]+')).join('.*')}$`);
	return {
		count: rules.size,
		headersFor(url: string) {
			const { host, pathname } = new URL(url);
			const headers = new Map<string, string>([['cache-control', 'public, max-age=0, must-revalidate']]);
			const ours = new Set<string>();
			for (const [path, { set, unset }] of rules) {
				if (!pattern(path).test(path.startsWith('/') ? pathname : `https://${host}${pathname}`)) continue;
				for (const name of unset) headers.delete(name);
				for (const [name, value] of set) {
					headers.set(name, ours.has(name) && headers.has(name) ? `${headers.get(name)}, ${value}` : value);
					ours.add(name);
				}
			}
			return headers;
		},
	};
}

/** Serves dist/ with the headers of dist/_headers. */
export async function serveDist() {
	const headers = parseHeaders(await readFile('dist/_headers', 'utf8'));
	const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
	const requests: string[] = [];
	const server = createServer((request, response) => {
		const { pathname } = new URL(request.url!, site);
		requests.push(pathname);
		const file = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
		readFile(join('dist', file)).then((body) => {
			const values = Object.fromEntries(headers.headersFor(site + pathname));
			// This server has no HTTPS, and Link needs no test here.
			delete values.link;
			response.writeHead(200, { ...values, 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
		}, () => response.writeHead(404).end());
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	return { requests, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}
