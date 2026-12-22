# AGENTS.md

Conventions for AI agents working here that the code alone doesn't reveal. `README.md` owns architecture, commands, and quality checks — read it first.

## Shared UI across Blog, Shell and Portfolio

Keep this section identical in `Thundernirmal/blog`, `Thundernirmal/zsh-web` and `Thundernirmal/Portfolio`. Before changing shared UI, compare the same interaction on the other two sites. If a convention changes, propose matching updates to all three guides and flag any pending work or intentional exception in the PR. Keep site-specific behavior below this section.

- Reuse the existing components and theme tokens. Keep Catppuccin Latte and Mocha, Instrument Sans for UI text and JetBrains Mono for code and terminal accents. Preserve theme selection across reloads.
- Match the existing Lucide icons, stroke weight and label spacing. Use SVG arrows, hide decorative icons from assistive technology and give icon-only controls accessible names.
- Keep mobile navigation visible while scrolling, with 44px touch targets and clear space above anchored headings. On desktop, underline the whole active section link, including its icon. Keep the underline inside the header during navigation. Preserve compact layouts and each site's utility controls.
- Preserve visible keyboard focus, shortcuts and reduced-motion behavior. Keep the shared “Back to top” action accessible.
- Before committing a shared UI change, check the affected flow on phone and desktop in both themes. Scroll first, switch sections, use Back and check for clipping or a jumping underline. Run the relevant local tests, review the staged diff for unrelated edits and include screenshots of visible changes in the PR.

## Shell site UI

- Chrome: `src/layouts/Layout.astro`, `src/components/layout/Header.astro` and `Footer.astro`, with `src/lib/theme.ts` (stored Latte/Mocha choice) and `src/lib/nav-underline.ts` (active-section underline). Tokens live in `src/styles/tokens.css` and `global.css`. `global.css` also has the shared component rules, and imports the rules of each page area after them, in the `components` layer: `terminal.css`, `commands.css`, `command-details.css`, `setup.css` and `prose.css` (Markdown). Keep the imports at that position and in that sequence, because later rules override earlier ones. `src/styles/docs.css` has the layout of the Guide pages.
- Layout: `.content-shell` is a 1600px frame with a `--gutter` inset, as on Portfolio. Page titles use `.page-title` (34px on phones to 68px on desktops) with the introduction directly below, section names `.section-title`, and lists are hairline rows rather than cards. This is a reference, so keep sections to 24px of padding on phones and 48px on desktops, and cap lists and detail pages with `.reading-width`. `.field` is the neutral ground behind a terminal; tint it only where the colour means something, as on the 404 page. Keep every grid track `minmax(0, 1fr)` so text at 200% wraps instead of scrolling the page sideways.
- Home: `src/pages/index.astro` with `src/styles/home.css`, which only that page loads. From 960px the name, introduction and actions stand beside the terminal at the same height, with the name at 76–88px. Keep it short on phones, with category colours and the closing green Install section as its only strong colours. The command index, the folded "What they change" lists and the terminal are built from the synced data, so never hard-code them or write command output by hand. The Install section repoints the colour tokens for its green ground; style anything inside it through tokens.
- Commands: `src/pages/commands.astro`, `src/pages/commands/[slug].astro`, `SearchCommands.tsx`, `CommandDetails.tsx`, `CopyButton.tsx`. Tips: `src/pages/tips.astro`, `TipsExplorer.tsx`, `TipRoulette.astro`. Docs: `src/layouts/DocsLayout.astro`, `src/pages/docs/[...slug].astro`, `src/components/docs/` (topic nav, mobile guide layout, search, history). Keyboard search: `/` and Ctrl/Cmd+K focus search through `src/hooks/useSlashFocus.ts` (which also owns j/k and arrow-key list navigation) and `src/components/docs/search.ts`.
- Controls: show focus with `outline-hidden` and a 3px ring in the full `--ring` color. Do not use `outline-none` or `ring-ring/50`, because `outline-hidden` keeps an outline in forced-colors mode. Use compact control sizes only with `(pointer: fine)`. A touch device gets a minimum of 44px at all widths. Some current controls do not obey these two rules yet.
- Motion: use `--motion-fast` (150ms) for a change of state, `--motion-base` (200ms) for a control that opens or turns, and `--motion-enter` (300ms) for content that enters. Each chevron turns 180 degrees in `--motion-base`.
- Command names: show `commandLabel(command)` from `src/lib/shell-docs.ts`, not `command.name`. An action has an ID such as `cgm-check`, but the user types `cgm check`.
- Regressions to avoid: the phone header growing past two compact rows or scrolling out of view; the underline leaving the header or jumping across Back, Forward, resize or rapid navigation; anchors or focus hidden under the sticky header; horizontal scroll at 320px; touch devices advertising the `/` shortcut; eager docs search payload; hydration-directive changes bundled with other work; exceeded payload or DOM budgets.
- Tests: `npm run verify` (includes `npm run budget`) and `npm run test:e2e`. The folder in `tests/e2e/` shows the area: `shell/` (header, underline, footer, theme, motion), `lists/` (commands and tips), `details/` (a command and its copy controls), `guide/` (topics and search), `home/` (home, 404 and setup pages), `data/` (extracted data) and `shared/`. The suffix of a file selects its projects: `.core` (all four), `.desktop`, `.mobile`, `.a11y`, `.build` or `.performance`; a file without a suffix runs nowhere. Put a test that visits pages of more than one area in `shared/`, and do not check page text there; use `expectRoute` and `headerLink` from `tests/e2e/helpers.ts`.

## Writing standard

Write all text that a user can read in ASD-STE100 Simplified Technical English. This includes page text, labels, accessible names, status text, documents, commit messages and pull requests. `docs/style/ste100.md` gives the rules and the names of items. It is a copy of the file in the shell repository: change only its last section, "Rules for the site". When a shell release changes the other sections, copy them again.

## Toolchain versions move as one unit

Node/npm versions live in four places: `.nvmrc`, `.node-version`, `package.json#engines`, and the requirements line in `README.md`. Bump all four in the same commit. CI installs Node from `.nvmrc`, and `.npmrc` sets `engine-strict=true`, so an out-of-sync engines field breaks installs for everyone downstream of you.

## One commit, one concern

A commit message describes every behavior change the commit makes — reversions included. Before committing, diff the staged work against your intent so a fix doesn't silently restore older values (an icon-swap commit once reverted a hydration directive and URL-param validation without a word in its message).

## Hydration strategy is load-bearing

`SearchCommands` and `TipsExplorer` hydrate with `client:visible` by design (defers JS until the island enters the viewport). Treat any hydration-directive change as a standalone perf decision: own commit, stated rationale, e2e confirmed green — the Playwright specs wait for hydration before interacting, so keep that pattern when touching them. Use `waitForSearchIsland` and, on `?command=` pages, `waitForDeepLinkedCommand` from `tests/e2e/helpers.ts`. Inside `expect.poll`, retry only idempotent actions (Ctrl/Cmd+K, reads); a retried click on a select, copy button or toggle can block on or undo the first attempt, which is how the suite became flaky on slow CI runners.

Engine-independent checks run in fewer projects (see `playwright.config.ts`): axe audits live in `*.a11y.spec.ts` (both Chromium projects) and built-output contracts in `*.build.spec.ts` (desktop Chromium). Put new tests that inspect only DOM semantics or emitted files there rather than in specs that run in every engine.

## Budgets and coverage for interactive changes

`npm run budget` gates payload and DOM size in `npm run verify`; CI enforces it too. Raising a limit in `scripts/check-budget.mjs` is a deliberate perf decision: own commit, stated rationale. New interactive behaviors ship with e2e tests that exercise them for real — a selector that matches nothing passes typecheck, so assert on actual focus/DOM outcomes.

## Category taxonomy has one source

`src/lib/categories.ts` owns category order, labels, styles, icons, and CSS tokens; `categoryTokens` derives alias→token mappings from the styles themselves, so aliases stay in lockstep automatically. Consume these exports everywhere UI renders categories; register new categories there only.

Astro client scripts reach the taxonomy through serialized data attributes (see `TipRoulette.astro`) because importing `categories.ts` into a script bundle would pull lucide-react into a non-React page. `src/lib/shell-docs.ts` is type-only plus pure functions and is safe to import client-side.

## Fonts

Fontsource variable-font CSS (`wght.css`) already ships `font-display: swap`; preload fonts through the imports in `Layout.astro`. Skip hand-written `@font-face` duplicates.

## Pull requests

The PR body lists every user-facing change the diff ships, so a reviewer can map each body line to commits and back. Features beyond the stated goal get their own bullet or their own PR.

## Before pushing

Run `npm run verify` for static checks and `npm run test:e2e` for UI changes.

## Guide snapshots and documentation

`GUIDE.md` in the [companion Zsh repository](https://github.com/Thundernirmal/zsh) owns guide content. `src/lib/guide-topics.mjs` owns topic order, titles, descriptions, and section assignments. Adding, renaming, removing, or duplicating a source `##` section requires a coordinated map update; unknown or missing sections deliberately fail sync. Keep shell behavior authoritative when adjusting extraction.

The site documents the latest release tag of the shell repository, not a newer commit of `master`. Drafts and prereleases do not count as a release. Regenerate with `npm run sync` from a clean clone of the release tag, and set `ZSH_CONFIG_DIR` to that clone. Do not use or change `~/.config/zsh`: it is the live shell configuration of the owner. Sync stops if the source has no release tag or has changes that are not in a commit. If the shell needs a repair, it needs a new release first. Then sync again. Review generated commands, tips, topic Markdown, heading mappings, search index, and source metadata together; never hand-edit generated files or only advance the source SHA. CI checks out the exact `commit` of `source.json` and verifies its `release` tag, so publish the release before CI fetches it. Only a new release changes the snapshot. A new commit does not change it, also if the commit changes only documents.

Agents run snapshot updates through the `shell-sync` skill (`.claude/skills/shell-sync/SKILL.md`, linked for Codex at `.agents/skills/shell-sync`). It covers sync, review, all checks, manual UI review, and small local commits, and it pushes or opens a PR only after the user confirms.

Old `/docs/#heading` links use the current guide's generated mappings, not a history of renamed anchors. Heading renames or duplicate-heading reordering require explicit compatibility handling if old public links must remain usable. Sync does not validate every link: inspect cross-topic anchors, repository file links, and image targets when changing guide structure or formatting.

Docs use `Layout.astro`, `PageHeader.astro`, the shared theme tokens, and existing Markdown styles. Keep navigation and search keyboard-accessible. The search index loads only for a nonempty query and is cached between topic pages; preserve this behavior and its separate payload budget. Avoid adding a framework or eager search payload without a stated performance rationale and appropriate browser coverage.

Before pushing a guide or extraction update, run `npm run verify` and `npm run test:e2e`, and manually review affected docs at mobile widths, search results, heading navigation, and code/table overflow. New parser syntax, command categories, availability checks, moved source files, or tip formats also need extraction-output review and appropriate regression coverage.
