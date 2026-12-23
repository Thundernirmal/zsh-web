// @ts-check
import { defineConfig } from 'astro/config';

import { preloadAssets } from './scripts/preload-assets.mjs';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import commands from './src/data/commands.json' with { type: 'json' };
import { satteri } from '@astrojs/markdown-satteri';
import { codePunctuationPlugin } from './src/lib/code-punctuation-plugin.mjs';
import { commandLinksPlugin } from './src/lib/command-links-plugin.mjs';
import { headingAnchorsPlugin } from './src/lib/heading-anchors-plugin.mjs';

// The history code must start after the router, because its listeners must run after those of the router. It
// must not wait for the code of the header. The script that Astro adds to each page is at the correct place.
/** @type {import('astro').AstroIntegration} */
const scrollPositions = {
	name: 'scroll-positions',
	hooks: {
		'astro:config:setup': ({ injectScript }) => {
			injectScript('page', "import { initScrollPositions } from '/src/lib/scroll-positions.ts'; initScrollPositions();");
		},
	},
};

// https://astro.build/config
export default defineConfig({
	site: 'https://zsh.nirmalkatariya.com',
	output: 'static',
	integrations: [react(), sitemap(), preloadAssets, scrollPositions],
	markdown: {
		// Plain code markup inherits the site's audited terminal palette and keeps
		// the long guide substantially smaller than a span-per-token highlighter.
		syntaxHighlight: false,
		// Inline code naming a registered command links to its reference page;
		// guide headings gain shareable self-links.
		processor: satteri({ hastPlugins: [commandLinksPlugin({ commands }), codePunctuationPlugin, headingAnchorsPlugin()] }),
	},
	prefetch: {
		prefetchAll: false,
		defaultStrategy: 'hover',
	},
	vite: {
		plugins: [tailwindcss()],
		build: {
			// Vite puts files of less than 4 KB into the CSS. For a font subset, each page then has to
			// load it before the first paint, also if the page has no character of that subset.
			assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
			rolldownOptions: {
				output: {
					// A shared chunk makes controller caching structural: Astro cannot
					// inline importing entry points, regardless of component filenames.
					// Router imports must stay shared without pulling docs controllers
					// into every site's ClientRouter entry point.
					codeSplitting: { groups: [
						// Avoid separate requests for the small helpers shared by the
						// header, the home page and the interactive routes.
						{
							name: 'router',
							test: (id) => /\/astro\/(?:dist|virtual-modules)\/(?:transitions|prefetch)/.test(id)
								|| id.endsWith('astro:transitions/client')
								|| id.endsWith('/src/lib/haptics.ts')
								|| id.endsWith('/src/lib/scroll-positions.ts'),
							priority: 1,
						},
						{ name: 'docs', test: (id) => id.includes('/src/components/docs/') && id.endsWith('.ts'), entriesAware: true },
					] },
				},
			},
		},
		// Discover router dependencies before the first request so late
		// optimization does not invalidate the dev toolbar's module URLs.
		optimizeDeps: {
			include: [
				'astro/virtual-modules/transitions-events.js',
				'astro/virtual-modules/transitions-router.js',
				'astro/virtual-modules/transitions-swap-functions.js',
				'astro/virtual-modules/transitions-types.js',
			],
		},
	},
});
