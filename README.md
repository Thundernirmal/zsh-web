# Nirmal's Shell

A searchable Astro reference for the aliases, functions, tips, and workflows in [Nirmal Katariya's Zsh config](https://github.com/Thundernirmal/zsh).

The site is published at [zsh.nirmalkatariya.com](https://zsh.nirmalkatariya.com).

## How the data stays in sync

The site documents the latest release of the shell repository. It does not document a newer commit of `master`. Drafts and prereleases do not count as a release.

The extractor reads a clean clone of the release tag, validates every registered command against `GUIDE.md` and its implementation, and writes the committed frontend datasets:

- `src/data/commands.json`, built from `lib/command-registry.zsh`, aliases, globals, and domain function documentation
- `src/data/tips.json`, built from `lib/tips-catalogue.zsh` with inferred categories, sources, and availability
- `src/content/docs/docs/*.md`, partitioned from `GUIDE.md` into a custom guide overview and ten topic pages, with repository-relative links pinned to the source commit
- `src/data/docs-links.json`, mapping legacy guide heading links to their new topic pages
- `src/data/docs-search.json`, the guide text index fetched only when a reader enters a search query
- `src/data/source.json`, recording the shell release tag, its commit, the source commit date, and the extractor schema version; CI checks out this exact commit and verifies the tag

To update the snapshot, make a clean clone of the latest release tag in an empty directory. Then sync from that clone:

```bash
tag=$(gh release view -R Thundernirmal/zsh --json tagName --jq .tagName)
src=$(mktemp -d)
git clone --branch "$tag" https://github.com/Thundernirmal/zsh.git "$src/zsh"
ZSH_CONFIG_DIR="$src/zsh" npm run sync
```

Review all generated changes and commit them together. The sync date is the source commit date, so repeated generation is deterministic.

`npm run sync` stops if the source commit has no release tag, or if the source has changes that are not in a commit. `npm run sync:check` stops if the source is at a different commit than the snapshot. The message gives the necessary release tag and the clone command.

If you do not set `ZSH_CONFIG_DIR`, the commands read `~/.config/zsh`. Do not use that directory as the source for a sync, because it can contain commits that are not in a release. Set `ZSH_CONFIG_DIR` also for `npm run verify` and `npm test`.

You can also start the **Update shell snapshot** workflow manually. With no input, it uses the latest release. You can give a different release tag. The workflow regenerates the data, runs `npm test`, and uploads a `shell-snapshot-patch` artifact. Review the patch, apply it locally with `git apply`, and commit the generated data through the normal review process. The workflow has read-only repository permissions.

`npm run sync` is the only project command that rewrites generated data. Astro Content Collections load the committed JSON through Zod schemas, providing build-time validation while keeping local and Cloudflare builds deterministic.

## Local development

Requires Node.js 22.22.3+ within the 22.x line, 24.16.0+ within 24.x, or 26.3.0+, and npm 10.9.2 or newer. `.nvmrc` and `.node-version` pin 22.22.3 for development and CI; `package.json#engines` declares the dependency-compatible supported range. Keep these declarations and this requirements line in sync when bumping.

```bash
npm ci
npm run dev
```

If a hosted shell injects `npm_config_allow_scripts` and npm reports `EALLOWSCRIPTS`, remove that host override for the install. The repository's reviewed esbuild approval remains in `package.json`:

```bash
env -u npm_config_allow_scripts -u NPM_CONFIG_ALLOW_SCRIPTS npm ci
```

Open the URL printed by Astro. To preview a production build:

```bash
npm run build
npm run preview
```

## Quality checks

Run the complete static and browser test suite before committing:

```bash
npm test
```

Install browser binaries once with `npx playwright install chromium firefox webkit` (CI also installs OS dependencies with `--with-deps`).

On other Linux distributions, Playwright may use Ubuntu browser builds. On Fedora, `sudo dnf install x264-libs` supplies the codec validation dependency when the configured repositories provide it. ABI-compatible ICU 74 and JPEG 8 libraries from Ubuntu's official archive can be kept in `~/.cache/ms-playwright/host-dependencies/lib` and linked into WebKit's bundled `sys/lib` folders. Refresh these links when installing a new WebKit build. This keeps compatibility libraries in the browser cache without replacing Fedora system libraries.

The ESLint 10 accessibility rules use an explicit peer override because `eslint-plugin-jsx-a11y` still declares support through ESLint 9. Lint and the browser accessibility suite validate this combination. The site imports `shadcn/tailwind.css` from its development dependency, so shared UI variants follow package updates rather than a manually maintained copy. `components.json` retains the Base UI Nova configuration for the generator.

The current shadcn CLI dependency tree reports seven high-severity audit entries rooted in the unpatched [braces stack-exhaustion advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm). These dependencies belong to the development generator; the website imports its CSS and does not bundle the CLI. Recheck the advisory when updating shadcn; do not force npm's suggested downgrade to shadcn 1.x or describe the dependency audit as clean until a compatible fix is available.

For the faster static validation gate without Playwright:

```bash
npm run verify
```

`npm run verify` verifies that generated data matches the current Zsh sources, runs ESLint and accessibility rules, checks for unused files, dependencies, and exports, runs Astro/TypeScript diagnostics, produces the static site, and enforces route HTML/DOM plus transitive JS/CSS/font budgets. `npm run budget` counts all reachable font subsets conservatively, rather than assuming a particular browser font selection. `npm test` additionally runs the Playwright suites: behavior specs in desktop Chromium/Firefox and mobile Chromium/WebKit, axe accessibility audits in desktop and mobile Chromium, and built-output contracts once in desktop Chromium. CI runs one job per browser engine against the `dist` artifact from the verify job. Browser tests include expanded/filter/error states, 320px reflow at 200% text sizing, and a Chromium CPU/network-constrained performance check. Physical-device Safari remains a manual release check.

Individual commands:

| Command | Purpose | Writes tracked files |
| --- | --- | --- |
| `npm run test:extract` | Run parser and semantic regression tests | No |
| `npm run sync` | Regenerate the Zsh reference datasets and guide | Yes |
| `npm run sync:check` | Confirm generated reference and guide match Zsh sources | No |
| `npm run lint` | Lint JavaScript, TypeScript, React, and Astro | No |
| `npm run lint:fix` | Apply safe ESLint fixes | Possibly |
| `npm run dead-code` | Find unused files, dependencies, and exports | No |
| `npm run check` | Run Astro and TypeScript diagnostics | No |
| `npm run build` | Type-check and build `dist/` | No tracked files |
| `npm run verify` | Run every required check and build | No tracked files |
| `npm run test:e2e` | Build and run desktop and mobile Playwright projects | No tracked files |
| `npm test` | Run static verification and the full Playwright matrix | No tracked files |

## Architecture

- Astro static pages with React islands for the route-critical search and filtering interfaces
- Custom Astro documentation under `/docs/`, using the shared site layout, topic cards, responsive navigation, section outlines, previous/next links, and on-demand guide search
- Astro-native, on-demand tip roulette with no React hydration cost
- Zod-validated Astro Content Collections backed by generated JSON
- A branded static `404.html` route for static hosting platforms
- shadcn/ui Base UI primitives with the Nova style
- Tailwind CSS v4 and Catppuccin Mocha semantic tokens
- TypeScript strict mode
- Static `dist/` output for Cloudflare Pages

Cloudflare Pages should use `npm run build` as the build command and `dist` as the output directory. The deployment environment does not need access to the private local Zsh source directory because generated JSON is committed.

Commands and Tips wait for a click or tap. Cloudflare Pages exposes their module preloads as HTTP `Link` headers, so even a speculative HTML request can download React and the search code. The build adds a Cloudflare Pages `Link` header for the home stylesheet and shared router chunk. Only the two search pages preload their React renderer and search component. Both still hydrate with `client:visible`. The sticky header shows progress while Astro prepares a page and while its search island loads. The progress line stays still under reduced motion.

Documentation renders through `Layout.astro`, sharing the site's header, footer, font loading, and Catppuccin tokens. `DocsLayout.astro` adds a desktop topic sidebar, a native mobile disclosure, inline search, and the existing Markdown reading styles. `src/lib/guide-topics.mjs` owns topic order and section ownership, shared by extraction and navigation. Unknown or missing source sections fail sync, and obsolete generated topic files are removed during sync. Edit the shell guide and this map rather than the generated Markdown. Old `/docs/#heading` links retain query parameters and map to their topic heading; without JavaScript they reveal a native link to the destination. The overview replaces the former full guide page.

Guide search fetches `/docs-search.json` only after a nonempty query, reuses the loaded index between topics, and works in both development and production. A stalled request aborts after ten seconds and exposes Retry. Query URL writes are coalesced to at most one per second while typing and flushed before link navigation or Enter; legacy redirects also carry the current input directly so a pending URL update cannot truncate it. Every edit is saved in tab-local session storage under a unique history-entry identity, so separate document loads cannot overwrite each other's query and immediate reload and Back/Forward restore the complete query while browser history throttling cannot stop filtering. Identity generation works on plain HTTP; ordinary and legacy fragment entries preserve Astro's router fields before receiving an identity. New navigations use their explicit URL query. `/` focuses search; Ctrl/Cmd+K accepts either case and selects the existing query. Escape and Clear reset it. Failed index loading stays idle while typing and has an explicit retry that returns focus to the search input; stale requests cannot disable search after navigation. If the controller fails to initialize, an independent bootstrap offers a native page reload, including after partial initialization; without JavaScript, a native message directs readers to the topics. Readiness is published only after required controls and listeners are installed. The full JSON index and docs JavaScript are budgeted separately. Guide controllers share a cacheable chunk selected by their module directory; the router remains shared with other routes without loading guide controllers there. The desktop navigation and native mobile disclosure have their final states before scripts load. No documentation framework, React island, or search service is required for the guide. Budget checks follow statically named assets, including literal backtick paths; interpolated asset paths fail with an actionable diagnostic.
