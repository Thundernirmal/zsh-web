import { appendFile, readFile, writeFile } from 'node:fs/promises';

/** @type {import('astro').AstroIntegration} */
export const preloadAssets = {
  name: 'shell/preload-assets',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      // Pages can start the shared stylesheet and router with the HTML response.
      const home = await readFile(new URL('index.html', dir), 'utf8');
      const css = home.match(/<link rel="stylesheet" href="(\/_astro\/[^"]+\.css)"(?! media)/)?.[1];
      const entry = home.match(/<script type="module" src="(\/_astro\/ClientRouter[^"]+\.js)"/)?.[1];
      if (!css || !entry) throw new Error('Missing home stylesheet or client router');
      // The larger router dependency would otherwise wait for the entry to arrive.
      const script = await readFile(new URL(entry.slice(1), dir), 'utf8');
      const chunk = script.match(/["']\.\/(router\.[\w-]+\.js)["']/)?.[1];
      const router = chunk ? `/_astro/${chunk}` : entry;
      await appendFile(new URL('_headers', dir),
        `\n/\n  Link: <${css}>; rel=preload; as=style, <${router}>; rel=preload; as=script; crossorigin\n`);

      // Only the search routes need React. Head links work for both a direct
      // visit and an Astro swap, without changing when client:visible runs.
      for (const route of ['commands', 'tips']) {
        const file = new URL(`${route}/index.html`, dir);
        const html = await readFile(file, 'utf8');
        const urls = Array.from(html.matchAll(/ (?:component|renderer)-url="(\/_astro\/[^"]+\.js)"/g), match => match[1]);
        if (urls.length !== 2) throw new Error(`Expected one search island on /${route}/`);
        const links = urls.map(url => `<link rel="modulepreload" href="${url}">`).join('');
        await writeFile(file, html.replace('</head>', links + '</head>'));
      }
    },
  },
};
