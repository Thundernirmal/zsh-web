# Nirmal’s Shell

This is a reference for the aliases, functions and tips of [Nirmal Katariya's Zsh configuration](https://github.com/Thundernirmal/zsh). Astro makes the site, and each page is static.

The site is at [zsh.nirmalkatariya.com](https://zsh.nirmalkatariya.com).

## Source of the data

The site documents the latest release of the shell repository. It does not document a newer commit of `master`. Drafts and prereleases do not count as a release.

The extractor reads a clean clone of the release tag. It compares each command in the registry with `GUIDE.md` and with the code of the command. Then it writes these files, which are in the repository:

- `src/data/commands.json`: the commands. The data comes from `lib/command-registry.zsh`, the aliases, the global aliases, and the help text of each command that explains its subcommands and options.
- `src/data/tips.json`: the tips from `lib/tips-catalogue.zsh`. The extractor adds the category, the source and the availability.
- `src/content/docs/docs/*.md`: the overview and ten topics of the Guide, from `GUIDE.md`. Links to files of the shell repository point to the source commit.
- `src/data/docs-links.json`: the topic page of each old `/docs/#heading` link.
- `src/data/docs-search.json`: the text index of the Guide. The browser gets it only when a user types a query.
- `src/data/source.json`: the release tag, its commit, the date of the commit and the version of the data schema. CI checks out this commit and verifies the tag.

To update the snapshot, make a clean clone of the latest release tag in an empty directory. Then sync from that clone:

```bash
tag=$(gh release view -R Thundernirmal/zsh --json tagName --jq .tagName)
src=$(mktemp -d)
git clone --branch "$tag" https://github.com/Thundernirmal/zsh.git "$src/zsh"
ZSH_CONFIG_DIR="$src/zsh" npm run sync
```

Read all generated changes and commit them together. The sync date is the date of the source commit, so each sync of one release gives the same files.

`npm run sync` stops if the source commit has no release tag, or if the source has changes that are not in a commit. `npm run sync:check` stops if the source is at a different commit than the snapshot. It also stops if the release tag is missing or is at a different commit, because the installation instructions clone that tag. The message gives the necessary release tag and the clone command.

If you do not set `ZSH_CONFIG_DIR`, the commands read `~/.config/zsh`. Do not use that directory as the source for a sync, because it can contain commits that are not in a release. Set `ZSH_CONFIG_DIR` also for `npm run verify` and `npm test`.

You can also start the **Update shell snapshot** workflow manually. With no input, it uses the latest release. You can give a different release tag. The workflow makes the data, runs `npm test`, and uploads a `shell-snapshot-patch` artifact. Read the patch and apply it with `git apply`. Then commit the data through the usual review. The workflow can only read the repository.

`npm run sync` is the only project command that writes generated data. Astro Content Collections load the JSON files and compare them with Zod schemas. Incorrect data stops the build. Thus a local build and a Cloudflare build give the same result.

## Local development

You must have one of these Node.js versions: 22.23.4 or newer in 22.x, 24.16.0 or newer in 24.x, or 26.3.0 or newer. You must also have npm 10.9.2 or newer. `.nvmrc` and `.node-version` select 22.23.4 for development and CI. `package.json#engines` gives the supported range. Change these files and this paragraph together.

```bash
npm ci
npm run dev
```

Some hosted shells set `npm_config_allow_scripts`, and then npm reports `EALLOWSCRIPTS`. If this occurs, remove the variable for the installation:

```bash
env -u npm_config_allow_scripts -u NPM_CONFIG_ALLOW_SCRIPTS npm ci
```

Open the URL that Astro prints. To see a production build:

```bash
npm run build
npm run preview
```

## Quality checks

Run all static and browser tests before you commit:

```bash
npm test
```

Install the browsers one time with `npx playwright install chromium firefox webkit`. CI also installs the packages of the operating system with `--with-deps`.

On other Linux distributions, Playwright can use the browser builds for Ubuntu. On Fedora, `sudo dnf install x264-libs` supplies the codec library, if the configured repositories have it. WebKit also needs the ICU 74 and JPEG 8 libraries from the official Ubuntu archive. Keep them in `~/.cache/ms-playwright/host-dependencies/lib`, and make links to them in the `sys/lib` directories of WebKit. Make these links again when you install a new WebKit build. This does not replace the system libraries of Fedora.

`package.json` has an override for ESLint 10, because `eslint-plugin-jsx-a11y` declares support only up to ESLint 9. Lint and the accessibility tests in the browsers test this combination. The site imports `shadcn/tailwind.css` from the development dependency, so the variants of the shared components change with the package. `components.json` keeps the Base UI Nova configuration for the generator.

`npm audit` must report no problem. Run it when you update a dependency. Do not accept a downgrade of a major version, for example to shadcn 1.x or Astro 5. Three rules in `package.json` need care:

- `overrides` gives `svgo` the corrected versions of its CSS parsers. Astro installs `svgo`, but the site does not use it. Remove the rule when `svgo` itself uses these versions.
- `typescript` stays in 6.0.x. `typescript-eslint` accepts only versions before 6.1, and `@astrojs/check` accepts only 5.x and 6.x. Update it when the two packages accept 7.x.
- `@types/node` stays in 22.x, the version of Node.js in `.nvmrc`. Then the type check rejects an API that Node.js 22 does not have.

For the static checks without Playwright:

```bash
npm run verify
```

`npm run verify` does these checks:

- The generated data agrees with the Zsh source.
- ESLint and its accessibility rules find no error.
- There are no unused files, dependencies or exports.
- Astro and TypeScript report no error, and the build completes.
- Each page is in its budget for HTML, elements, JavaScript, CSS and fonts. `npm run budget` counts all font subsets that a page can load.

`npm test` also runs the Playwright tests. The behavior tests run in Chromium and Firefox on a desktop, and in Chromium and WebKit on a phone. The axe accessibility tests run in the two Chromium projects. The tests of the build output run one time, in desktop Chromium. CI runs one job for each browser engine, with the `dist` artifact of the verify job.

The browser tests include open rows, filters, error states and a 320px page with text at 200%. One Chromium test uses a slow processor and a slow network. Test Safari on a real device manually before a release.

Individual commands:

| Command | Purpose | Changes files in Git |
| --- | --- | --- |
| `npm run test:extract` | Run the tests of the parser and the data | No |
| `npm run sync` | Make the reference data and the Guide again | Yes |
| `npm run sync:check` | Make sure that the generated files agree with the Zsh source | No |
| `npm run lint` | Lint JavaScript, TypeScript, React and Astro | No |
| `npm run lint:fix` | Apply the safe corrections of ESLint | Possibly |
| `npm run dead-code` | Find unused files, dependencies and exports | No |
| `npm run check` | Run the diagnostics of Astro and TypeScript | No |
| `npm run build` | Do the type check and build `dist/` | No |
| `npm run budget` | Compare the build with the budgets | No |
| `npm run verify` | Run all static checks and the build | No |
| `npm run test:e2e` | Build, then run the desktop and phone projects of Playwright | No |
| `npm test` | Run the static checks and all Playwright tests | No |

## Architecture

- Static Astro pages, with React islands for the search and filters of the commands and the tips
- A Guide below `/docs/` with the shared site layout, topic navigation, a list of sections, links to the previous and next topic, and a search
- Random tips in Astro, with no React
- Astro Content Collections with Zod schemas for the generated JSON
- A static `404.html` page for the host
- shadcn/ui components on Base UI, in the Nova style
- Tailwind CSS v4, with tokens for Catppuccin Latte and Mocha
- TypeScript in strict mode
- Static `dist/` output for Cloudflare Pages

On Cloudflare Pages, the build command is `npm run build`, and the output directory is `dist`. The host does not need the Zsh source, because the generated files are in the repository.

### Page loads

The links to Commands and Tips load their page only after a click or a tap. Cloudflare Pages sends the module preloads of a page as HTTP `Link` headers. Thus also a prefetch of the HTML can download React and the search code. The build adds a `Link` header for the home stylesheet and the shared router. Only the two search pages preload React and their search component. Both use `client:visible`.

HTML routes have a cache age of 60 seconds, so a hover and a click make one request. Each route must match only one `Cache-Control` rule in `public/_headers`. The sticky header shows a progress line if a page change takes more than 200 ms. The line does not move if the user prefers reduced motion.

### Guide

`Layout.astro` supplies the header, the footer, the fonts and the tokens. `DocsLayout.astro` adds the topic navigation for desktops, the topic menu for phones, the search and the Markdown styles. On all devices, the navigation has its final state before the scripts load.

`src/lib/guide-topics.mjs` gives the sequence of the topics and the sections of each topic. The extractor and the navigation use it. An unknown section or a missing section stops the sync, and the sync removes old topic files. Change the Guide in the shell repository or change this map. Do not change the generated Markdown.

Old `/docs/#heading` links go to the correct heading of the topic page and keep the query parameters. Without JavaScript, they show a link to that page.

### Guide search

- **Index:** The browser gets `/docs-search.json` after the first query and uses it again on the other topics. A request stops after ten seconds. Then the page shows the "Retry search" button, which returns the focus to the search field.
- **Results:** `src/components/docs/match.ts` finds and ranks the results. A match in a heading comes before a match in the text. The search also finds options that start with `-` and key names that contain `+`.
- **Keys:** `/` moves the focus to the search. Ctrl+K or Command+K also selects the query. Escape and the "Clear search" button remove the query.
- **URL:** The query goes into the URL a maximum of one time each second, and before the page opens a link. An old `/docs/#heading` link gets the current text directly.
- **History:** Each change goes into the session storage of the tab, with an ID for each history entry. A reload, Back and Forward thus restore the full query. This operates also on HTTP, and also if the browser limits history updates. A new visit uses the query of its URL.
- **Failures:** An old request cannot stop the search after a page change. If the search code does not start, a small independent script offers a reload of the page. Without JavaScript, a message tells the user to select a topic.
- **Code:** The Guide scripts are in one shared file that the browser can cache. Other pages do not load it. The index and the JavaScript have different budgets. The Guide uses no React, documentation framework or search service.

The budget check follows asset paths that are constant text. If a path contains a variable, the check stops with a message.
