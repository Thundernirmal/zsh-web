# AGENTS.md

These are the rules for AI agents that the code alone does not show. `README.md` contains the architecture, the commands and the quality checks. Read it first.

## Shared UI across Blog, Shell and Portfolio

Keep this section identical in `Thundernirmal/blog`, `Thundernirmal/zsh-web` and `Thundernirmal/Portfolio`. Before changing shared UI, compare the same interaction on the other two sites. If a convention changes, propose matching updates to all three guides and flag any pending work or intentional exception in the PR. Keep site-specific behavior below this section.

- Reuse the existing components and theme tokens. Keep Catppuccin Latte and Mocha, Instrument Sans for UI text and JetBrains Mono for code and terminal accents. Preserve theme selection across reloads.
- Match the existing Lucide icons, stroke weight and label spacing. Use SVG arrows, hide decorative icons from assistive technology and give icon-only controls accessible names.
- Open each link to a different site in a new tab, with `rel="noopener"`, except links in Blog article prose. Show the Lucide up-right arrow after its text, and add the hidden text “(opens in a new tab)”. The arrow always means a new tab. Links within a site and links in Blog article prose stay in the same tab.
- Write the site names with a typographic apostrophe (U+2019): “Nirmal’s Notes” and “Nirmal’s Shell”.
- Keep mobile navigation visible while scrolling, with 44px touch targets and clear space above anchored headings. On desktop, underline the whole active section link, including its icon. Keep the underline inside the header during navigation. Preserve compact layouts and each site's utility controls.
- Preserve visible keyboard focus, shortcuts and reduced-motion behavior. Keep the shared “Back to top” action accessible.
- Before committing a shared UI change, check the affected flow on phone and desktop in both themes. Scroll first, switch sections, use Back and check for clipping or a jumping underline. Run the relevant local tests, review the staged diff for unrelated edits and include screenshots of visible changes in the PR.

## Shell site UI

### Files

- **All pages:** `src/layouts/Layout.astro`, and `Header.astro` and `Footer.astro` in `src/components/layout/`. `src/lib/theme.ts` keeps the selected theme, and `src/lib/nav-underline.ts` moves the line below the current section.
- **Sticky elements:** Chrome on Android puts sticky elements too high by the height of the address bar while a view transition runs. During a theme change, `src/lib/theme.ts` keeps the elements in `stickyParts` in place, as on the blog. Add each new sticky element there. A desktop browser does not show this fault, also with phone emulation. The test in `tests/e2e/shell/theme-header.core.spec.ts` makes the same movement.
- **Styles:** the tokens are in `src/styles/tokens.css`. `global.css` has the base styles and the rules of shared components. After those rules, it imports one file for each area in the `components` layer: `terminal.css`, `commands.css`, `command-details.css`, `setup.css` and `prose.css` (Markdown). Keep the imports at that position and in that sequence, because a later rule replaces an earlier rule. `docs.css` has the layout of the Guide pages. `print.css` loads with `media="print"`, and paper always shows Latte.
- **Outside links:** `src/components/ExternalLink.tsx`. In the Guide, `src/lib/external-links-plugin.mjs` changes the links of the generated Markdown.
- **Home:** `src/pages/index.astro` with `src/styles/home.css`. Only the home page and the 404 page load that file.
- **Commands:** `src/pages/commands.astro`, `src/pages/commands/[slug].astro`, `SearchCommands.tsx`, `CommandDetails.tsx` and `CopyButton.tsx`. `src/lib/command-search.ts` finds and ranks the results.
- **Tips:** `src/pages/tips.astro`, `TipsExplorer.tsx` and `TipRoulette.astro`.
- **State of the two lists:** `src/hooks/useListState.ts` keeps the filters in the URL, and the number of rows in the history entry. `src/hooks/list-bootstrap.ts` is an inline script that hides the list before the search code loads.
- **Scroll positions:** `src/lib/scroll-positions.ts` keeps the position of each history entry and restores it after Back, Forward and reload. It starts itself after the router, because the sequence of the listeners is important. `astro.config.mjs` puts the two into one file: do not divide them. The inline script in `src/lib/entry-bootstrap.ts` runs first. It gives an entry its state again if the browser lost it during a reload. It also reads the position at the start of Back and Forward, because Chromium calls the router before a later listener. `scroll-positions.ts` also keeps a link such as “Back to top” in the page when the URL has a query that the router does not know. The lists and the Guide change their height later, so they restore it again. Do not read the position from `history.state`: the router of Astro does not update it there.
- **Guide:** `src/layouts/DocsLayout.astro`, `src/pages/docs/[...slug].astro` and `src/components/docs/`. That directory has the topic navigation, the layout for phones, the search, its ranking (`match.ts`) and its history.

### Layout

- `.content-shell` is a frame of 1600px with a `--gutter` at each side, as on Portfolio.
- Page titles use `.page-title`, from 34px on phones to 68px on desktops. The introduction is directly below the title. Section names use `.section-title`.
- Lists are rows with a thin line between them, not cards.
- This site is a reference. Keep the padding of a section to 24px on phones and 48px on desktops. Limit the width of lists and detail pages with `.reading-width`.
- `.field` is the neutral ground behind a terminal. Give it a color only if the color has a meaning, as on the 404 page.
- Make each grid column `minmax(0, 1fr)`. Then text at 200% goes to the next line, and the page does not scroll to the side.

### Home page

- From 960px, the name, the introduction and the buttons are beside the terminal and have the same height. The name has a size of 76px to 88px.
- Keep the page short on phones. Its only strong colors are the category colors and the green Install section at the end.
- The command index, the closed "What they change" lists and the terminal come from the synced data. Do not write their content or command output by hand.
- The Install section gives different values to the color tokens for its green ground. Style its content with tokens.

### Command text

- Show `commandLabel(command)` from `src/lib/shell-docs.ts`, not `command.name`. A subcommand has an ID such as `cgm-check`, but the user types `cgm check`.
- `src/lib/command-cautions.ts` has one caution for each command that is not read-only. If you change a caution, compare it with the code of the command. A test fails if a caution is missing.

### Controls and motion

- Show focus with `focus-visible:outline-hidden` and a 3px ring in the full `--ring` color. Do not use `outline-none` or `ring-ring/50`. In forced-colors mode, `outline-hidden` draws an outline. Without `focus-visible:`, each control thus has an outline at all times.
- Use compact control sizes only with `(pointer: fine)`. A touch device gets a minimum of 44px at all widths.
- Use `--motion-fast` (150ms) for a change of state and `--motion-base` (200ms) for a control that opens or turns. Use `--motion-enter` (300ms) for content that enters. Each chevron turns 180 degrees in `--motion-base`.
- Scrolls are instant. Only a click on a link to a near place on the same page moves smoothly (`Header.astro`). Do not set `scroll-behavior` in CSS, because Back and reload then show a movement.
- `/`, Ctrl+K and Command+K move the focus to the search. In a list, `j`, `k` and the arrow keys move between the rows. The down arrow goes from the search field to the first row. `src/hooks/useSlashFocus.ts` and `src/components/docs/search.ts` contain these keys.

### Regressions to prevent

- The phone header has more than two compact rows, or it scrolls out of view.
- The underline leaves the header, or it jumps after Back, Forward, a resize or fast navigation.
- The sticky header covers a heading or the focused control.
- A page scrolls to the side at 320px.
- A touch device shows the `/` shortcut.
- The Guide index loads before a query.
- Back or reload loses the filters, the open row or the position of a list.
- A page is larger than its budget.
- A change of a hydration directive is in the same commit as other work.

### Tests

Run `npm run verify`, which includes `npm run budget`, and `npm run test:e2e`.

The directory in `tests/e2e/` shows the area:

| Directory | Area |
| --- | --- |
| `shell/` | Header, underline, footer, theme, motion, print and host headers |
| `lists/` | Commands and tips |
| `details/` | One command and its copy controls |
| `guide/` | Topics and search |
| `home/` | Home page, 404 page and setup pages |
| `data/` | Extracted data |
| `shared/` | Pages of more than one area |

The suffix of a file selects its projects: `.core` (all four), `.desktop`, `.mobile`, `.a11y`, `.build` or `.performance`. A file without a suffix does not run. Do not check page text in `shared/`. Use `expectRoute` and `headerLink` from `tests/e2e/helpers.ts`.

## Writing standard

Write all text that a user can read in ASD-STE100 Simplified Technical English. This includes page text, labels, accessible names, status text, documents, commit messages and pull requests. `docs/style/ste100.md` gives the rules and the names of items. It is a copy of the file in the shell repository: change only its last section, "Rules for the site". When a shell release changes the other sections, copy them again.

## Versions of Node.js and npm

The versions are in four places: `.nvmrc`, `.node-version`, `package.json#engines` and "Local development" in `README.md`. Change all four in the same commit. CI installs Node.js from `.nvmrc`. `.npmrc` sets `engine-strict=true`, so an incorrect `engines` field stops each installation.

## One subject for each commit

A commit message describes each change of behavior in the commit, also a change back to an old value. Before you commit, compare the staged files with your intention. An icon commit once put back an old hydration directive and removed the validation of URL parameters. Its message did not say so.

## Hydration

`SearchCommands` and `TipsExplorer` use `client:visible`. Thus the browser loads their JavaScript only when the list comes into view. A change of a hydration directive is a performance decision. Put it in its own commit, give the reason, and run the browser tests.

The Playwright tests wait for hydration before they use a control. Use `waitForSearchIsland` from `tests/e2e/helpers.ts`. On pages with `?command=`, use `waitForDeepLinkedCommand`.

In `expect.poll`, repeat only an action that is safe to do two times, for example Ctrl+K or a read. A second click on a select, a copy button or a toggle can cancel the first click. This made the tests unstable on slow CI runners.

Checks that do not depend on the browser engine run in fewer projects. Refer to `playwright.config.ts`. The axe tests are in `*.a11y.spec.ts` (the two Chromium projects), and the tests of the build output are in `*.build.spec.ts` (desktop Chromium). Put a new test there if it reads only DOM semantics or built files.

## Budgets and tests for interactive changes

`npm run budget` limits the size and the number of elements of each page. It is part of `npm run verify`, and CI runs it also. A higher limit in `scripts/check-budget.mjs` is a performance decision. Put it in its own commit with the measured values and the reason.

Give each new interactive behavior a browser test that uses it. A selector that finds nothing passes the type check. Thus test the focus or the DOM that results. Make sure that the test fails without your change.

## Categories

`src/lib/categories.ts` is the only source for the sequence, labels, styles, icons and CSS tokens of the categories. `categoryTokens` gets the tokens of the aliases from the styles, so the two always agree. Use these exports in all places that show a category, and add a new category only there.

Client scripts of Astro get the categories from data attributes. Refer to `TipRoulette.astro`. An import of `categories.ts` into such a script adds lucide-react to a page without React. `src/lib/shell-docs.ts` contains only types and pure functions, so a client script can import it.

## Fonts

The CSS of Fontsource (`wght.css`) already has `font-display: swap`. Preload fonts through the imports in `Layout.astro`, and do not add `@font-face` rules for the same fonts. The fallback `@font-face` rules in `tokens.css` are not duplicates. They give the system fonts the measured dimensions of the web fonts, so text does not move when the web fonts load. Measure them again if a font changes.

## Pull requests

The PR body lists each change that a user can see. A reviewer must be able to find the commit for each line. Give a feature that is not part of the goal its own line or its own PR.

## Before you push

Run `npm run verify` for the static checks. For a UI change, run also `npm run test:e2e`.

## Guide snapshots and documentation

`GUIDE.md` in the [shell repository](https://github.com/Thundernirmal/zsh) contains the text of the Guide. `src/lib/guide-topics.mjs` contains the sequence, titles, descriptions and sections of the topics. If a `##` section of the source is new, changes its name, goes away or occurs two times, change the map also. The sync stops if a section is unknown or missing. When you change the extraction, the behavior of the shell has priority.

The site documents the latest release tag of the shell repository, not a newer commit of `master`. Drafts and prereleases do not count as a release. Run `npm run sync` from a clean clone of the release tag, and set `ZSH_CONFIG_DIR` to that clone. Do not use or change `~/.config/zsh`: it is the live shell configuration of the owner. Sync stops if the source has no release tag or has changes that are not in a commit. If the shell needs a repair, it needs a new release first. Then sync again.

Examine the commands, tips, topic files, heading map, search index and source metadata together. Do not change a generated file by hand, and do not change only the source SHA. CI checks out the exact `commit` of `source.json` and verifies its `release` tag, so publish the release before CI fetches it. A new release changes the snapshot. A new commit does not change it, also if the commit changes only documents. After a repair of the extractor, sync again from the same release tag, and commit the data together with the repair.

The help text of a command supplies its options and subcommands. The tables of `GUIDE.md` supply the other names of a subcommand, for example `npkg remove` / `rm`. The sync stops if the code of the command does not accept such a name. The sync reads this text in the code of the command. If a different function prints it, `FUNCTION_DOC_HELPERS` in `scripts/extract.mjs` gives that function. The sync stops if a command has a help option and the sync finds no help text. If a command name contains only symbols, `SYMBOL_NAMES` in `scripts/extract-semantics.mjs` makes its URL, for example `dot-dot`. If the URL of a command changes, add a 301 redirect to `public/_redirects`.

Agents update the snapshot with the `shell-sync` skill (`.claude/skills/shell-sync/SKILL.md`, with a link for Codex at `.agents/skills/shell-sync`). It includes the sync, the review, all checks, the manual UI review and small local commits. It pushes or opens a PR only after the user confirms.

Old `/docs/#heading` links use the headings of the current Guide. There is no history of old heading names. If a heading changes its name, or if equal headings change their sequence, the old link stops. Add a rule if the old link must continue to operate. Sync does not check each link. When you change the structure of the Guide, check the links between topics, the links to repository files and the images.

The Guide pages use `Layout.astro`, `PageHeader.astro`, the shared tokens and the Markdown styles. Make sure that the keyboard can operate the navigation and the search. The index loads only for a query, stays in the cache between topics and has its own budget. Do not add a framework or load the index earlier without a performance reason and browser tests.

Before you push a change of the Guide or the extraction, run `npm run verify` and `npm run test:e2e`. Then look at the changed pages on a phone width. Check the search results, the links to headings, and wide code and tables. Also examine the output and add tests for new parser syntax, categories, availability checks, tip formats or moved source files.
