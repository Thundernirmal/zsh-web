# Site fix plan

- Status: Complete. The owner has the remaining tasks in [Status](#status)
- Date: 2026-12-22. Updated on 2026-12-22 for shell release `v2026.12.23`
- Site: <https://zsh.nirmalkatariya.com/> at commit `049caab`
- Shell snapshot on the site now: `cd515399`
- Shell release to use: `v2026.12.23` (`f67deb9`)
- Source: a review by 13 QA agents in Chromium, Firefox and WebKit, plus three requests from the owner
- Shell repository issues: complete. Refer to [Shell release](#shell-release)

This plan divides all open work into packages. One agent does one package. In the parallel stage, no two packages change the same file.

## Contents

- [Shell release](#shell-release)
- [Order of work](#order-of-work)
- [Rules for all agents](#rules-for-all-agents)
- [Contracts between packages](#contracts-between-packages)
- [W0: Preparation](#w0-preparation)
- [W1: Site shell, motion and delivery](#w1-site-shell-motion-and-delivery)
- [W2: Command and tip lists](#w2-command-and-tip-lists)
- [W3: Command details](#w3-command-details)
- [W4: Guide](#w4-guide)
- [W5: Home and setup pages](#w5-home-and-setup-pages)
- [W6: Extracted data](#w6-extracted-data)
- [W7: Final sync and checks](#w7-final-sync-and-checks)
- [Tasks for the owner](#tasks-for-the-owner)
- [Decisions](#decisions)
- [Issue index](#issue-index)
- [Status](#status)

## Shell release

The shell repository issues ZSH-103 to ZSH-111 are repaired and released in `v2026.12.23`. Do not repair them here. Do not use the old report on the branch `docs/site-review-issues`.

These changes in the release are important for the site:

| Change in the shell repository | Effect on the site |
| --- | --- |
| All summaries, tips, help text and Guide text are in STE. | A sync changes 16 generated files. Seven desktop Chrome tests fail. Refer to W0. |
| The tip text changed. | Tips get new IDs. Old links to these tips stop. This is expected. |
| `fbr` has the class `write`. | The site shows a caution for `fbr`. |
| `extract`, `ff`, `ft`, `fkill`, `zdoctor`, `zmachine` and `zwork` explain each option in `--help`. | The site does not extract this text yet. Refer to A10. |
| The Guide has the sections "Before you start", "Update" and "Remove". | They are on `/docs/installation/`. Get Started can link to them. Refer to A5. |
| The install command uses the release tag. | Get Started must show the same command. Refer to O2c. |
| `docs/style/ste100.md` is the writing guide. | This repository must use the same file. Refer to O1. |
| `AGENTS.md` has rules for site snapshots. | The `shell-sync` skill, `README.md` and `AGENTS.md` here must agree with them. |
| The text "defaults to" is not in the `upkg` help now. | The site cannot find the default subcommand. Refer to A11. |

A trial sync on 2026-12-22 gave 55 commands and 86 tips. `npm run verify` passed, including the budgets.

The review examined the site with the old snapshot. Thus some counts and search positions in this plan can be different after the sync. These items were checked again with `v2026.12.23`: A2, A9, A10, and the search phrases in C4.

## Order of work

All work goes into one pull request. A lead agent controls the work. The lead makes the integration branch `fix/site-review`, which contains this plan and the current `main`. Each package has a local branch. The lead merges each package into the integration branch.

| Stage | Packages | Condition to start |
| --- | --- | --- |
| 1 | W0 | `fix/site-review` exists. |
| 2 | W1, W2, W3, W4, W5, W6 in parallel | W0 is on `fix/site-review`, and all tests pass. |
| 3 | W7 | W1 to W6 are on `fix/site-review`. |

W0 is necessary because `global.css` and `core.spec.ts` contain work for almost all packages. W0 divides these files. Then each package has its own files.

The lead merges the packages of stage 2 in this sequence: W6, W1, W3, W2, W4, W5. A merge conflict shows that an agent changed a file of a different package.

## Rules for all agents

1. Read `README.md`, `AGENTS.md`, this section and your package. Then start.
2. Work only in the Git worktree of your package. Run `npm ci` there. Do not use a link to a different `node_modules` directory.
3. Make your branch from `fix/site-review` after the previous stage is merged. Use the branch name in your package. Do not push it, and do not open a PR.
4. Change only the files in the file list of your package. You can add new files only in the locations that the list gives.
5. If you must change a different file, do not change it. Write the necessary change in your final report.
6. In stage 2, a file that is in no package list is frozen. Examples are `README.md`, `AGENTS.md`, `package.json`, `src/lib/shell-docs.ts`, `tests/e2e/shared/` and this plan. Put necessary text for these files in your final report. The lead or W7 applies it.
7. Do not edit generated files by hand. Only W0, W6 and W7 can regenerate them.
8. Do not increase a budget in stage 2. If your change is more than a budget, write the measured values in your final report.
9. Keep each exported name, prop and `data-*` attribute that a different package uses. Refer to the contracts.
10. Reproduce each issue before you repair it. Use the snapshot of W0. If you cannot reproduce it, write that in your final report.
11. Add a test that fails before the repair and passes after it. Use your own test folder.
12. Make one commit for each issue or closely related group of issues.
13. Write all text that a user can read in ASD-STE100 Simplified Technical English. Refer to `docs/style/ste100.md`, which W0 adds.
14. Set `ZSH_CONFIG_DIR` to a clean clone of the shell release tag for all sync, verify and test commands. Do not use or change `~/.config/zsh`. It is the live shell configuration of the owner.
15. Set `PLAYWRIGHT_PORT` to the port of your package. You can run your own specs at any time with a maximum of two workers.
16. Before you finish, run `npm run verify` and all specs of your package. Only one full build or full test run can operate on the computer at a time. Use the lock file that the lead gives you.
17. Examine the changed pages at 1280px and 390px in Latte and Mocha.
18. In your final report, list the completed issues, the issues that you could not reproduce, the commits and the test results.

Line numbers in this plan refer to commit `049caab`. The sync and the file division in W0 move some of these lines.

**Priority:** P1 gives users incorrect information or stops a task. P2 is a clear defect or an important improvement. P3 is a small improvement.

**Effort:** S is a small change. M changes more than one file or needs a design decision.

## Contracts between packages

These agreements let the packages work at the same time.

| Contract | Owner | Used by |
| --- | --- | --- |
| `source.json` has a new string field `release`, for example `v2026.12.23`. The `commit` field stays. | W0 | W1, W4, W5 |
| `commandLabel(command)` in `src/lib/shell-docs.ts` gives the name that a user can type. For an action, it gives the real command, for example `cgm check`. For all other types, it gives `command.name`. | W0 | W2, W3, W5 |
| `tokens.css` has `--motion-fast: 150ms`, `--motion-base: 200ms` and `--motion-enter: 300ms`. All chevrons turn 180 degrees in `--motion-base`. | W0 | W1 to W5 |
| Focus style: `focus-visible:outline-hidden` with a 3px ring in the full `--ring` color. Do not use `outline-none` or `ring-ring/50`. In forced-colors mode, `outline-hidden` draws an outline. | W0 records it. Each package applies it in its own files. | W1 to W5 |
| Compact control sizes apply only with `(pointer: fine)`. A touch device gets a minimum of 44px at all widths. | W0 records it. Each package applies it in its own files. | W1 to W5 |
| `HighlightText`, `SyntaxCode`, `CopyButton`, `CommandDetails`, `CategoryBadge` and `PageHeader` keep their current props. New props must be optional. | Owner of the file | All |
| `src/lib/copy.ts`, `src/lib/command-search.ts`, `src/lib/categories.ts` and `src/lib/guide-topics.mjs` keep their current exports. | Owner of the file | All |
| `docs-search.json` keeps its record format. W6 can add records for `####` headings. | W6 | W4 |

## W0: Preparation

- Stage: 1, alone
- Branch: `fix/w0-preparation`
- Test port: 4200
- Do the three parts in sequence, each as a group of commits

**Files:** all files. No other package runs in this stage.

### Part 1: Use the latest release tag

This is an owner request. Now the site documents the newest commit of the shell repository (branch `master`). It must document the latest release tag.

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| O2 | P2 | M | `scripts/extract.mjs:896` records only `HEAD` of the local source. A sync can publish a commit that is not in a release. | Add `release` to `source.json` and increase `schemaVersion`. Stop the sync if the source commit has no release tag, or if the working tree has changes. Let `ZSH_CONFIG_DIR` point to a clean clone of the tag. | `npm run sync` with a clone of `v2026.12.23` writes the tag and commit `f67deb9`. A sync from an untagged commit stops with a clear message. |
| O2 | P2 | S | `.github/workflows/update-shell.yml` has the default ref `master`. | Make the input optional. If it is empty, find the latest release. Do not use drafts or prereleases. Get tags in the checkout step. | A manual run with no input uses the latest release tag. |
| O2 | P2 | S | `npm run sync:check` reads `~/.config/zsh` by default. It fails when that checkout is newer than the snapshot. This occurred in the review. | If the commits are different, show the necessary release tag and the clone command in the message. Keep the CI checkout of the exact `commit`. | The message tells the user how to get the correct source. CI passes. |
| A11 | P2 | S | `command-search.ts:95` finds the default subcommand of `upkg` with the text "defaults to". The new help text does not contain it. After the sync, the examples `upkg` and `upkg --only brew,npm` are not adjacent to `outdated`. No current test finds this. | Read "(default)" in the description of the subcommand. | A test checks that both examples are adjacent to `outdated`. |
| O3 | P2 | M | `.claude/skills/shell-sync/SKILL.md` tells the agent to use the current `HEAD` of `~/.config/zsh`. | Change the skill as the steps below show. | A dry run of the skill selects the latest release tag and does not change `~/.config/zsh`. |

Changes to the `shell-sync` skill:

1. In the description and step 1, replace "newer commit" and "current `HEAD`" with "latest release tag".
2. Find the tag with `gh release view -R Thundernirmal/zsh --json tagName --jq .tagName`. This command ignores drafts and prereleases.
3. Clone the tag into a new temporary directory: `git clone --branch "$TAG" https://github.com/Thundernirmal/zsh.git "$SRC"`. Do not use a shallow clone. Step 3 of the skill needs the history.
4. Set `ZSH_CONFIG_DIR="$SRC"` for `npm run sync`, `npm run verify` and `npm test`.
5. Compare the tag with `release` in `src/data/source.json`. If they are the same, stop. There is nothing to sync.
6. If `master` has commits after the tag, tell the user. Do not sync these commits.
7. If the shell repository needs a repair, the repair needs a new release. Then sync again.
8. Use the tag in the branch name, commit message, PR title and PR body. Example: `sync/shell-v2026.12.23`.
9. Delete the temporary clone at the end.
10. Keep all other rules in the skill. `.agents/skills/shell-sync` is a link to the same file.

Also change these places:

- `README.md`, section "How the data stays in sync". Agree with the snapshot rules in `AGENTS.md` of the shell repository.
- `AGENTS.md`, section "Guide snapshots and documentation".
- `scripts/extract-integration.test.mjs` and `scripts/snapshot-patch.test.mjs`. Their test repositories need a tag.

Then sync to `v2026.12.23`, or to a newer release if there is one. Do these steps:

1. Run `npm run sync` with the clone of the tag. Examine all generated changes.
2. Repair A11.
3. Update the seven tests that failed in the trial sync. In `core.spec.ts` they are at lines 888, 931, 947, 967, 1115 and 1136. In `desktop.spec.ts` the test is at line 223.
4. Six of these tests look for old text. The test at line 888 does not expect the new `-h, --help` option of `upkg`. Keep the purpose of each test.
5. Run all tests in all four projects. The trial used only `desktop-chrome`, so other tests can also fail.
6. Record the totals. They are the baseline for part 2.

### Part 2: Divide shared files

Do not change behavior in this part.

1. Divide `src/styles/global.css`. Import the new files in the same cascade layer and the same sequence.

   | New file | Content of `global.css` | Next owner |
   | --- | --- | --- |
   | `src/styles/terminal.css` | `.terminal-*` rules, lines 408 to 452 | W5 |
   | `src/styles/commands.css` | `.command-reference-link` and `.command-row*` rules, lines 454 to 505 | W2 |
   | `src/styles/command-details.css` | `.command-page*` and `.detail-*` rules, lines 507 to 521 and 690 to 706 | W3 |
   | `src/styles/setup.css` | `.steps*` rules, lines 523 to 541 | W5 |
   | `src/styles/prose.css` | `.markdown-doc` rules, lines 543 to 688 | W4 |

2. Divide the end-to-end tests by the package that owns the code. Use these folders: `tests/e2e/shell/`, `lists/`, `details/`, `guide/`, `home/`, `data/` and `shared/`.
3. Give each spec a suffix that selects its projects: `.core.spec.ts`, `.desktop.spec.ts`, `.mobile.spec.ts`, `.a11y.spec.ts`, `.build.spec.ts` or `.performance.spec.ts`. Change `playwright.config.ts` to select by suffix. Keep the current projects.
4. Put a test that visits pages of more than one package in `shared/`. A shared test must not check page text.
5. Add the items in [Contracts between packages](#contracts-between-packages) that W0 owns.
6. Correct the file names in `AGENTS.md`.

Done when:

- The test count and results are the same as the baseline of part 1.
- The built CSS has the same rules in the same sequence.
- Screenshots of each page type at 1280px and 390px are the same in both themes.

### Part 3: Add the writing standard

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| O1 | P2 | M | The documents and the site do not use one writing standard. The Guide has four names: Docs, Shell Guide, the guide and shell GUIDE. | Copy `docs/style/ste100.md` from shell release `v2026.12.23`. Refer to it in `AGENTS.md` and `.github/copilot-instructions.md`. | All packages can use the file for their text. |

Do not write a different guide. Keep the content of the shell file. If the site needs more rules, put them in the section "Rules for the site" at the end.

Use the names in the table "Names of items". Examples: "Guide" for `/docs/`, "option", "picker", "preview" and "subcommand". The heading `Flags:` in the `upkg` help is an exception.

You can add a script that reports long sentences. It must only report. It must not stop the build.

## W1: Site shell, motion and delivery

- Stage: 2
- Branch: `fix/w1-site-shell`
- Test port: 4201

**Files:**

```text W1
src/layouts/Layout.astro
src/components/layout/Header.astro
src/components/layout/Footer.astro
src/components/PageHeader.astro
src/styles/global.css
src/styles/tokens.css
src/styles/print.css
src/lib/theme.ts
src/lib/reveal.ts
src/lib/nav-underline.ts
src/lib/navigation-status.ts
src/lib/haptics.ts
src/lib/copy.ts
src/lib/utils.ts
public/_headers
public/og-image.png
public/robots.txt
public/favicon*
scripts/preload-assets.mjs
astro.config.mjs
tests/e2e/shell/**
```

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| B3 | P2 | S | Tab through the header scrolls the page to the top. In Chromium, 1520px becomes 0 after four Tabs. WebKit also moves. Cause: `scroll-padding-top`, `global.css:22`. | Add to header links and buttons: `scroll-margin-top: calc(-1 * (var(--site-header-height, 5rem) + 1rem))`. | The scroll position does not change during four Tabs at 1280px and 390px. |
| B4 | P2 | S | A page change from a scrolled page moves the full page 600px to 3570px during the fade. Cause: `transition:name="page-content"` in `Layout.astro`. | Remove the transition name from `main` and the footer. Keep the header name. Use a 180ms fade on the root. | No `page-content` view-transition group moves. The old page does not become blank. |
| B6 | P2 | S | Back and reload start at the top and move to the old position in 0.3s to 0.7s. Links to a Guide section also scroll a long distance. Cause: `scroll-smooth`, `global.css:18`. | Set `scroll-behavior: auto` while the browser restores a position and on page load. Keep smooth scroll for short moves in a page. | After Back, no frame shows an intermediate position. |
| B7 | P2 | M | Clicks during a view transition are lost. A second theme click within approximately 450ms has no effect. Cause: the click goes to `<html>`, so `theme.ts` does not get it. | If a click hits `<html>` during a transition, call `skipTransition()`. Then send the click to the correct element. | Two `page.mouse.click` calls 100ms apart give the first theme again. A fast header click opens the page. |
| B10a | P3 | S | Scroll reveals blink. Visible blocks become dim and then bright again (`reveal.ts`). | Do not animate a block that is already in the viewport. | Opacity never decreases after the first paint. |
| B11a | P3 | S | The progress line flashes on fast page changes and starts again for the search. | Wait 200ms before the line appears. Do not start it again for search hydration. | A page change shorter than 200ms shows no line. |
| E1a | P2 | S | Header links, theme button, skip link and footer links show no focus in forced-colors mode. | Apply the focus contract in `global.css`. Add forced-colors rules for the current section. | Each control has a visible outline in forced-colors mode. |
| E3a | P2 | S | The Latte focus ring has a contrast of 2.35:1. The minimum is 3:1. | Use the full `--ring` color. | The computed contrast is 3:1 or more in both themes. |
| E5a | P3 | S | A subpage marks its section with `aria-current="page"` (`Header.astro:45`). | Use `aria-current="true"` on subpages. Keep the underline rule correct. | Only the section page itself has `page`. |
| F1a | P2 | S | Inline code breaks in the middle of an option, for example `--` / `plain`. Base rule: `global.css:42`. | Use `inline-block` with `max-width: 100%`, as `SyntaxCode.tsx` does. | `/troubleshooting/` has no broken option at 1440px, 1024px and 390px. |
| H1 | P2 | M | Printed pages lose content. Tables are cut, the skip link covers text, and sections overlap on command pages. | Add `print.css`. Hide navigation, search and copy buttons. Force Latte. Wrap table code. Use block layout. Load it with `Layout.astro`. | PDF files of `/docs/packages/` and `/commands/npkg/` show all text on A4 and Letter. |
| H2 | P2 | S | The browser downloads the Guide page two times after a hover. Its prefetched copy cannot be used again. | Give HTML routes `max-age=60, stale-while-revalidate=600`. Use one rule for each route. A `/*` rule can join with the `/_astro/*` rule. | A hover and a click make one document request in Chromium and Firefox. `/_astro/*` stays immutable. |
| H3 | P2 | M | Text moves when Instrument Sans loads. The Guide overview had a layout shift of 0.17 in 3 of 7 loads. | Add fallback fonts with adjusted metrics (`tokens.css:257`). | Layout shift is less than 0.1 with a 700ms font delay. |
| H6 | P3 | S | A theme change does not go to other open tabs. | Add a `storage` listener in `theme.ts`. | A second tab changes without a reload. |
| H8a | P3 | S | Other sites cannot show `og-image.png`. The `pages.dev` copy can be indexed. The share image is generic. | Remove the inherited `Cross-Origin-Resource-Policy` for this file and send `cross-origin`. Add `X-Robots-Tag: noindex` for the `pages.dev` host. Make a better image. | A cross-origin `<img>` loads. The `pages.dev` response has the header. |
| H8b | P3 | S | The 404 page has a canonical link to a redirect. | In `Layout.astro`, remove the canonical link and add `noindex` for the 404 page. | The built 404 page has no canonical link. |
| H9 | P3 | S | The title fade delays the largest paint by approximately 150ms (`PageHeader.astro:13`). | Do not fade the title on the first load. | First and largest paint are almost equal on `/commands/`. |
| O2a | P2 | S | The footer shows only a commit. | Show the release tag and link to the release. | The footer shows the value of `source.release`. |
| O1a | P2 | S | Text in these files is not in STE. | Rewrite it. | Refer to rule 13. |

The Blog has the same defects for B3 and B6. The focus ring (E3a) is shared. Write proposed changes for the Blog and Portfolio in your final report.

The footer links have a font weight of 500 here and 400 on the other two sites. Change them to 400.

## W2: Command and tip lists

- Stage: 2
- Branch: `fix/w2-lists`
- Test port: 4202

**Files:**

```text W2
src/components/SearchCommands.tsx
src/components/TipsExplorer.tsx
src/components/HighlightText.tsx
src/components/ui/accordion.tsx
src/components/ui/select.tsx
src/components/ui/input.tsx
src/components/ui/input-group.tsx
src/components/ui/toggle-group.tsx
src/components/ui/kbd.tsx
src/components/ui/empty.tsx
src/components/ui/item.tsx
src/hooks/**
src/lib/command-search.ts
src/pages/commands.astro
src/pages/tips.astro
src/styles/commands.css
tests/e2e/lists/**
```

Do B2, C1 and C2 together. They have the same cause: two copies of the URL code. Make one shared hook in `src/hooks/`.

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| B1 | P2 | S | If a row is open, a click on a lower row moves that row off the screen. It moved from 350px to -668px on a desktop and to -1907px on a phone. | Keep the clicked row at its position after the open row closes. Use an instant scroll correction. | Open `cgm`, then `cgm-check`. The second row stays in the viewport on phone and desktop. |
| B2 | P2 | M | An open row takes control of the page. Open `upkg`, search `git`, open a result and go Back. The search is empty and all rows show. Reload and "Back to top" also go to the open row (`SearchCommands.tsx:109-153`). | Remove `command` from the URL when a filter hides that row. Scroll to the row only on a new visit, not on reload, Back, Forward or `#top`. | The search stays after reload and Back. "Back to top" gets to 0 with an open row. |
| C1 | P2 | M | Text that the user types before hydration is lost. Commands keeps the text but shows 55 results. Tips removes the text. | On mount, read the current value of the field. | Hold the script, type `git`, then release it. The field and the results agree on both pages. |
| C2 | P2 | S | Fast typing removes the search field and all rows in WebKit. WebKit stops `replaceState` after 100 calls in 10 seconds. The error is not caught (`SearchCommands.tsx:139`, `TipsExplorer.tsx:131`). | Limit the rate of URL updates and catch the error, as `docs/search.ts` does. | 150 fast key presses in WebKit do not remove the page content. |
| B9 | P2 | M | Back removes the "Show More" state on Tips. 72 tips become 24. | Keep the visible count in the history state. | Back shows the same count and position. |
| B10b | P3 | S | If the user holds `j`, focus moves faster than the scroll (`useSlashFocus.ts:51`). | Scroll instantly when `event.repeat` is true. | The focused row stays in the viewport. |
| B11b | P3 | S | Panels appear with no transition, and the chevron changes its icon. | Turn the chevron as the contract says. Fade the panel in 160ms. Do not animate its height. | The motion stops with reduced motion. |
| C3 | P2 | M | Results are almost alphabetical. `port` shows `ports` near the end of the results (`SearchCommands.tsx:171`). | Put name prefix first, then name, description and other data. | `port` shows `ports` first. `install` shows `npkg` before `bigfiles`. |
| C4 | P2 | M | Usual phrases have no result: `switch branch`, `go back`, `password`, `port 3000`. The new summaries repaired `untar` and `large files`. `uninstall` suggests `install`. | Add a short list of synonyms. Do not suggest an opposite word. For no results, link to the same search in the Guide and Tips. | Each phrase finds the correct command. `untar` and `large files` continue to find `extract` and `bigfiles`. |
| C6 | P2 | M | `/commands/?q=` and `?cat=` first show all 55 rows. This continues for 1.4s to 1.8s on a slow phone. | Hide the list until the filter applies, only when the URL has a filter. Keep `client:visible`. The page must work without JavaScript. | No unfiltered row is visible in the first frames. |
| C8 | P2 | S | `/tips/?q=upkg&cat=security` says that no tips match, but the category hides 14 tips. | Name the category. Add a "Search all categories" button that keeps the text. | The button shows the 14 tips. |
| C9 | P3 | S | A search with more than one word has no highlight. A long URL makes the phone page wider (`HighlightText.tsx:18`, `SearchCommands.tsx:388`). | Highlight each word. Let the filter chip and the empty text wrap. | `undo commit` shows highlights. A 68-character word does not widen a 412px page. |
| D1 | P2 | S | The filter menu opens below the sticky header at 844x390 (`ui/select.tsx:79`). | Keep the menu in the space below the header. | A touch on the first option selects it at 844x390 and 320x568. |
| D3a | P2 | S | On a tablet, the filter chip is 20px high, "Reset all" 24px, "Details" 28px and the filters 36px. | Apply the target size contract. | All are 44px or more on touch devices at 820px and 1180px. |
| D4a | P2 | S | The phone keyboard hides all results during typing. | On a touch device, scroll the field to a position immediately below the header on focus. | At 390x330, the first result is visible. |
| D5a | P3 | S | On a phone, the category menu cuts its labels (`ui/select.tsx:84`). A touched name stays purple. The chevron covers "Details" at 200% text. | Size the menu to its content. Use the hover color only with `(hover: hover)`. Keep space for the chevron. | All three are correct at 320px and 390px. |
| E1b | P2 | S | Search, filters and rows show no focus in forced-colors mode. The selected type has no indication there. | Apply the focus contract. Add a forced-colors rule for the selected type. | Each control has a visible outline. |
| E2b | P2 | S | Focus goes to `<body>` after a filter chip is removed. After Escape in an open row, the next Tab goes to the next command (`useSlashFocus.ts:95`). | Move focus to the search field, or to the row. | `document.activeElement` is correct in all three engines. |
| E5b | P3 | M | `j`, `k` and `/` operate in all parts of the page and cannot be stopped. The count speaks on each key. The selected type has only 1.17:1 contrast. | Use `j` and `k` only when focus is in the list. Speak the count after a delay. Make the selected type clearer. | WCAG 2.1.4 is satisfied for `j` and `k`. |
| F2 | P2 | S | `..`, `...`, `....` and `-` are between `H` and `L` (`commands.astro:7`). | Use the sort sequence of the home page. | The dot commands are first. |
| F6 | P2 | S | Tips are in the sequence of a hash. | Sort by category, then by command. | Tips for one command are together. |
| H7a | P3 | M | Without JavaScript, 62 tips cannot be read, and the controls have no effect. | Show all tips without JavaScript. Add a message and hide the controls. | All tips are in the page with JavaScript off. |
| A8a | P2 | S | The list shows names that a user cannot type, for example `cgm-check`. | Use `commandLabel()`. Change the type label "Action" to "Subcommand". | The list shows `cgm check`. |
| O1b | P2 | S | Text in these files is not in STE. | Rewrite it. | Refer to rule 13. |

## W3: Command details

- Stage: 2
- Branch: `fix/w3-details`
- Test port: 4203

**Files:**

```text W3
src/components/CommandDetails.tsx
src/components/CopyButton.tsx
src/components/SyntaxCode.tsx
src/components/CategoryBadge.tsx
src/components/ui/badge.tsx
src/components/ui/button.tsx
src/components/ui/separator.tsx
src/components/ui/table.tsx
src/lib/categories.ts
src/lib/guide-mentions.ts
src/lib/command-cautions.ts
src/pages/commands/[slug].astro
src/styles/command-details.css
tests/e2e/details/**
```

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| A2b | P1 | S | The pages of the seven global aliases have no link to the Guide section that tells how to start them. W6 corrects the availability text. | Add a link to `/docs/shell-basics/#global-aliases` for the `global_alias` type. | All seven pages have the link. |
| A6 | P2 | M | All commands that write have the same caution (`CommandDetails.tsx:350`). `gun` and `gpr` have no arguments, but the text says to review them. | Add `command-cautions.ts` with one specific result for each command. Example for `extract`: "Removes a `.gz`, `.bz2`, `.xz`, `.lzma` or `.Z` input after a successful extraction. Use `--keep` to keep it." | A test fails if a `write` or `mixed` command has no caution. This includes `fbr`, which is new in the `write` class. |
| A8b | P2 | S | The page title of an action is a name that a user cannot type. | Use `commandLabel()` and the label "Subcommand". Keep the URL. | `/commands/cgm-check/` has the title `cgm check`. |
| D3b | P2 | S | Copy buttons are 28px and the link button is 32x24 on tablets (`CopyButton.tsx:66`). | Apply the target size contract. | They are 44px or more on touch devices. |
| E1c | P2 | S | Buttons and copy buttons show no focus in forced-colors mode (`ui/button.tsx:9`). | Apply the focus contract. | Each button has a visible outline. |
| E5c | P3 | S | `/commands/upkg/` has 11 buttons with the name "Copy example". The Latte button text on hover has 4.36:1 contrast. | Put the command in each name. Increase the contrast to 4.5:1. | Names are unique. Contrast passes. |
| F5 | P2 | S | On 25 pages, the button adjacent to "Syntax" copies an example and not the syntax. | Remove this button. The example has its own button. | Each copy button copies the text adjacent to it. |
| F7a | P3 | M | Read-only Security commands are red, but the real cautions are gray. `extract` starts with 11 "Uses X if available" labels. Arguments with spaces have no color. Text in the feature table is not aligned. | Give cautions a warning color and icon. Use one "Optional tools" row. Read brackets before spaces in `SyntaxCode.tsx`. Align the baselines. | `[pkg ...]` and `[args]` have the same color. |
| F9 | P3 | S | `peek`, `zhelp`, `zmachine` and `ztheme` are in no related list (`[slug].astro:26`). | Select the related commands from the current position in the list, not always from the start. | Each command is in a minimum of one related list. |
| F10 | P3 | S | Category names are not clear. "Search & Process" contains only search commands. "Package Updates" contains package removal. | Use "Search" and "Packages". Keep the keys and URLs. | `?cat=` links continue to work. |
| H5 | P2 | S | Titles and descriptions have little information, for example "gpr \| Nirmal's Shell" (`[slug].astro:32`). | Use "gpr: Zsh alias \| Nirmal's Shell". Make the description from the type, description and syntax. | All 55 titles are unique and contain the type. |
| O1c | P2 | S | Text in these files is not in STE. | Rewrite it. | Refer to rule 13. |

## W4: Guide

- Stage: 2
- Branch: `fix/w4-guide`
- Test port: 4204

**Files:**

```text W4
src/layouts/DocsLayout.astro
src/components/docs/**
src/pages/docs/**
src/pages/docs-search.json.ts
src/lib/command-links-plugin.mjs
src/lib/heading-anchors-plugin.mjs
src/styles/docs.css
src/styles/prose.css
scripts/command-links-plugin.test.mjs
tests/e2e/guide/**
```

The Guide text comes from the shell repository. Do not change it here.

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| B5 | P2 | M | During a search, a sidebar section link opens the wrong position. On `/docs/themes/` with `git`, the heading is 1754px from the top. | Scroll to the section in the page and clear the search results. | The heading is less than 48px below the header. |
| B8 | P2 | S | In Firefox, the first visit to a section link sometimes stops after the heading. This occurred in 3 of 6 new loads. The fonts load late (`docs/layout.ts:17`). | Align again after `document.fonts.ready`. Do not do this if the user scrolled. | Nine new Firefox loads all show the heading below the header. |
| C5 | P2 | M | The search ranks the correct section low. `ff` is 10 of 19. `ls` finds "credentials" first. `ctrl-r` finds nothing, but `ctrl+r` operates (`docs/search.ts:139`). | Put full words and headings first. Treat `-` and `+` as equal in key names. Add a short list of synonyms, for example `keyring` and `clipboard`. | `ff`, `fkill` and `ztheme` show their own section in the first three results. |
| D2 | P2 | M | On a phone, the helpers table shows only the command column. On a desktop, the package table is cut next to empty space (`prose.css`, from `global.css:650-654`; `docs.css:80`). | On a phone, stack tables that have two columns. Show a shadow at the edge if more content is available. Let wide tables use all of the column. | "Purpose" is visible at 390px. "Upgrade" is visible at 1440px. |
| D4b | P2 | S | The phone keyboard hides the search results. | Scroll the field to a position immediately below the header on focus. | At 390x330, the first result is visible. |
| D5b | P3 | S | On a tablet, an open "On This Page" makes "Browse the Guide" too narrow (`docs.css:13`). | Use two fixed columns. | The label stays on one line at 820px. |
| E3b | P2 | S | Focus rings are cut in the sidebar and code blocks. The ring can seem to show the wrong item (`docs.css:81`, `docs.css:96`). | Draw the ring inside the item. | The full ring is visible on each sidebar link and code block. |
| E5d | P3 | S | 54 of 55 tables and code blocks are Tab stops when they do not scroll. | Set `tabIndex` and a label only when the content scrolls. | A table that fits is not a Tab stop. |
| F1b | P2 | S | Inline code in the Guide breaks in the middle of options. | Use the same rule as F1a in `prose.css`. | `-F` and `--all` stay on one line at 390px and 1440px. |
| F3 | P2 | M | The outline does not show the current section. It does not contain the six helper headings on `/docs/commands/` (`DocsLayout.astro:25`). | Set `aria-current="location"` during scroll. Include `####` headings on this page. | The current section changes during scroll. `ff and ft` is in the outline. |
| F4a | P2 | S | The Guide does not link to Get Started or Troubleshooting. The overview sends new users to GitHub. | Add both links to the overview and topic navigation. | Both pages are one click from each Guide page. |
| F11 | P3 | M | `/` goes to the top, and Escape does not go back. Two controls clear the search. Results use boxes, not lines. The Copy button changes width. | Restore the position on Escape. Keep one clear control. Use hairline rows. Set a minimum width. | Escape restores the scroll position. |
| B11c | P3 | S | The Guide chevrons use a different duration. | Use the motion contract. | The duration is `--motion-base`. |
| E1d | P2 | S | Some Guide controls show no focus in forced-colors mode. | Apply the focus contract. | Each control has a visible outline. |
| F7b | P3 | S | The Guide stops at 1274px, but other pages stop at 1312px or 1393px. | Use the same width as `.reading-width`. Do this together with D2. | The right edges agree at 1440px. |
| O2b | P2 | S | The Guide footer shows only a commit. | Show `source.release`. | The release tag is visible. |
| O1d | P2 | S | Interface text in these files is not in STE. | Rewrite it. | Refer to rule 13. |

## W5: Home and setup pages

- Stage: 2
- Branch: `fix/w5-home-setup`
- Test port: 4205

**Files:**

```text W5
src/pages/index.astro
src/pages/get-started.astro
src/pages/troubleshooting.astro
src/pages/404.astro
src/pages/tips.json.ts
src/components/ShellSnippet.astro
src/components/TipRoulette.astro
src/components/TerminalHero.astro
src/components/TerminalPrompt.astro
src/components/TerminalWindow.astro
src/components/ui/card.tsx
src/styles/home.css
src/styles/setup.css
src/styles/terminal.css
tests/e2e/home/**
```

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| A1 | P1 | S | Get Started tells the user to run `autoload -Uz compinit && compinit -i` in a terminal (`get-started.astro:19`). It must be in `~/.zshrc`, before the source block. Without a framework, completions are not registered. | Set `kind="config"`. Put the step before the source block. Tell Oh My Zsh users to skip it. | The label is "Add to ~/.zshrc". Change the old test that expects four "Run in terminal" labels (`core.spec.ts:665`). |
| A3 | P2 | S | There is no step to load the shell again before `zdoctor`. The user gets "command not found". | Add `exec zsh` before `zdoctor`. | The sequence is the same as in the Guide. |
| A4 | P2 | S | Troubleshooting has incorrect or weak help. It says that icons need `ZSH_UI_GLYPHS=nerd`, but this is the default in UTF-8 locales. It starts with commands that do not exist if the configuration did not load. | Start with a file check, `exec zsh` and the full path of `check-deps.sh`. Correct the icon section: `NO_NERD_FONT=1`, its location, and separate help for `lsd`. Add a section for an incorrect prompt. Add section links and copy buttons. | Each command operates in a shell that did not load the configuration. |
| A5 | P2 | M | There is no information about update, removal or compatibility. | Add "Before you start": GNU/Linux only, fzf 0.68.0 or newer with an installation link, and the aliases and history settings that change. Add "Update" and "Remove". The Guide has these sections now. Give a short version, and link to `/docs/installation/#before-you-start`, `#update` and `#remove`. If the facts are different, the Guide has priority. Add a "Select a theme" step. | A user can find how to install, update and remove the configuration from this page. All links operate. |
| O2c | P2 | S | Get Started clones the newest commit, but the site documents a release. | Make the clone command from `source.release`: `git clone --branch <release> https://github.com/Thundernirmal/zsh.git "$HOME/.config/zsh"`. Refer to decision Q1. Remove the note about the difference. | The command is the same as in the Guide. |
| B11d | P3 | S | The random tip changes 12 sentences at 80ms. The hero has two entrance animations. Chevrons use a different duration. | Use 5 or 6 changes that become slower, from 60ms to 180ms. Remove the inner animation (`TerminalHero.astro:18`). Use the motion contract. | The total time is approximately 600ms. |
| C7 | P2 | S | `/` and Ctrl+K have no effect on the home page. | Add a small script that focuses the search field. Do not add React. | Both shortcuts focus the field. |
| E1e | P2 | S | Some setup controls show no focus in forced-colors mode. | Apply the focus contract. | Each control has a visible outline. |
| E2a | P2 | S | The random tip button loses focus after Enter (`TipRoulette.astro:216`). | Use `aria-disabled`, not `disabled`. | Focus stays on the button. A second Enter operates. |
| E4 | P2 | S | With WCAG text spacing, the title is cut and a 390px page becomes 518px wide (`home.css:32`). | Let the title wrap. | The page does not scroll sideways at 320px and 390px. |
| F4b | P2 | S | Few pages link to Troubleshooting. The 404 page has no search field. | Add links between Get Started, Installation and Troubleshooting. Add a search field and both links to the 404 page. | Each page links to the next step. |
| F7c | P3 | S | At 1920px, the lines on setup pages continue 550px after the text. | Use the `.reading-width` value in `setup.css`. | Lines and text stop together. |
| F8 | P3 | S | The home page does not say that this is a configuration that a user can install. | Use "A Zsh configuration for GNU/Linux" in the introduction. | The first screen gives the type and the platform. |
| F12 | P3 | S | The home tip has no command link or copy button. After a load failure, it keeps the old category. Command names in "What they change" are not links. | Add the links and the button. Clear the old data on failure. | All names open their page. |
| A8c | P2 | S | The home index shows names that a user cannot type. | Use `commandLabel()`. | The index shows `cgm check`. |
| H7b | P3 | S | Without JavaScript, copy buttons and the random tip button have no effect. | Hide them. | No inactive button is visible. |
| H9b | P3 | S | The home title fade delays the largest paint (`index.astro:46`). | Do not fade the title on the first load. | First and largest paint are almost equal. |
| O1e | P2 | M | Text on these pages is not in STE. | Rewrite it. | Refer to rule 13. |

## W6: Extracted data

- Stage: 2
- Branch: `fix/w6-data`
- Test port: 4206

**Files:**

```text W6
scripts/extract.mjs
scripts/extract-semantics.mjs
scripts/extract-semantics.test.mjs
scripts/extract-integration.test.mjs
scripts/docs-guide.mjs
scripts/docs-guide.test.mjs
scripts/generated-docs.mjs
scripts/generated-docs.test.mjs
scripts/guide-topics.test.mjs
scripts/registry-metadata.mjs
scripts/registry-metadata.test.mjs
scripts/snapshot-patch.test.mjs
src/lib/content-schemas.ts
src/lib/guide-topics.mjs
src/content.config.ts
src/data/**
src/content/**
public/_redirects
tests/e2e/data/**
```

Use the snapshot of W0. Do not sync a newer release in this package. The issues in this table still exist with `v2026.12.23`.

| ID | Priority | Effort | Problem | Change | Done when |
| --- | --- | --- | --- | --- | --- |
| A2a | P1 | S | `G`, `H`, `L`, `T`, `W`, `NE` and `NUL` are off by default. Their data says only that a tool must be installed (`extract.mjs:91`, `extract.mjs:729`). The `G` example fails on a default installation. | For `global_alias`, set the availability to "Off by default. Set `ZSH_GLOBAL_ALIASES=1` before you load `init.zsh`." Add the tool condition after it. | A test checks all seven commands. |
| A2c | P2 | S | Three tips say "Available when the G global alias is defined" (`extract.mjs:401`). | Use the text of A2a. | The tips give the setting. |
| A9a | P3 | S | `peek` lists `cat`, which it does not use (`extract.mjs:77`). `bcat` expands to the private function `_zsh_bcat`. | Use "bat, batcat or sed". Show the public result of `bcat`: `bat --style=numbers --paging=never`. | The data agrees with the shell code. |
| A10 | P2 | M | The help text of `ff`, `ft`, `extract`, `fkill`, `zdoctor`, `zmachine` and `zwork` now explains each option. The site does not show it. `FUNCTION_DOC_HELPERS` (`extract.mjs:97`) does not contain these commands, and the parser reads only the heading `Flags:` (`extract.mjs:504`). | Add the usage functions: `_ff_usage`, `_ft_usage`, `_extract_usage`, `_fkill_usage`, `_zdoctor_usage` and `_zmachine_usage`. The help text of `zwork` is in the function itself. Read `Options:` and `Flags:` as the same section. | `/commands/ff/` lists `--hidden` and `--no-ignore`. `/commands/extract/` explains `--keep`. `/commands/zwork/` lists its subcommands. The page budgets pass. |
| C5b | P2 | S | The search index has no records for `####` headings (`docs-guide.mjs:39`). | Add a record for each of these headings. Keep the record format. | `fkill` has its own record. The index stays in its budget. |
| H8c | P3 | M | Four commands have URLs such as `/commands/item-a3d4a7/` (`extract.mjs:865`). | Use names such as `dot-dot`. Add 301 redirects from the old URLs in `public/_redirects`. `?command=` links use a different ID and do not change. | Old and new URLs open the correct page. |

## W7: Final sync and checks

- Stage: 3, alone
- Branch: `chore/w7-final-sync`
- Test port: 4207

**Files:** all files. No other package runs in this stage.

1. Make sure that W1 to W6 are merged into `fix/site-review`.
2. Run the `shell-sync` skill as a dry run. It must select the latest release tag. Sync again only if the release is newer than the snapshot of W0.
3. Apply the text for `README.md` and `AGENTS.md` from the reports of W1 to W6.
4. Rewrite `README.md`, `AGENTS.md`, `.github/copilot-instructions.md` and `SKILL.md` in STE (O1). Keep the shared UI section of `AGENTS.md` the same on all three sites. Propose changes to that section to the owner.
5. Read all pages. Make sure that each item has one name and that the text is in STE.
6. If a budget is not sufficient, compare the measured values. Change a budget only in a separate commit with a reason.
7. Run `npm test` in all four projects. Record the totals.
8. Check these paths by hand in all three engines: install, find and copy a command, find a Guide section, and Back from each page type.
9. Set the status of this plan to "Complete" and mark each issue.

One test is unstable under load: "immediate reload and history traversal restore the complete pending query" on `mobile-webkit`. It failed one time and then passed 26 of 26 times. Find the cause if it fails again.

## Tasks for the owner

These tasks are not in a repository.

| ID | Priority | Task |
| --- | --- | --- |
| H4 | P2 | Cloudflare sends `strict-transport-security: max-age=0` on all three sites. Set a short `max-age`. Increase it after a check of all subdomains. |
| H8d | P3 | Two Cloudflare analytics scripts load on each page. Stop one of them. |
| B3, B6, E3 | P2 | Approve the related changes for the Blog and Portfolio. |

## Decisions

The plan uses the recommended answer until the owner changes it.

| ID | Question | Recommended answer |
| --- | --- | --- |
| Q1 | Must the install command use the release tag? | Yes. Then the user gets the version that the site documents. The clone has no active branch, so the update steps must select the next tag. |
| Q2 | Must old plans and reviews in `docs/plan/` and `docs/reviews/` change to STE? | No. They are historical records. All active documents and all site text must change. |
| Q3 | Must the Guide text on the site change to STE? | It is complete. `GUIDE.md` in `v2026.12.23` is in STE, and the sync in W0 copies it. |

## Issue index

The IDs are the same as in the review report. A letter after the ID shows that more than one package has a part of the issue.

| Review ID | Location in this plan |
| --- | --- |
| A1, A3, A4, A5 | W5 |
| A2 | W3 (A2b), W6 (A2a, A2c) |
| A6 | W3 |
| A7 | Complete in `v2026.12.23`. The sync in W0 brings the repair |
| A8 | W0 (`commandLabel`), W2 (A8a), W3 (A8b), W5 (A8c) |
| A9 | W6 (A9a). The incorrect tips are complete in `v2026.12.23` |
| A10 | W6. New: this was part of A6 in the review |
| A11 | W0. New: found in the trial sync of `v2026.12.23` |
| B1, B2, B9 | W2 |
| B3, B4, B6, B7 | W1 |
| B5, B8 | W4 |
| B10 | W1 (B10a), W2 (B10b) |
| B11 | W1 (B11a), W2 (B11b), W4 (B11c), W5 (B11d) |
| C1, C2, C3, C4, C6, C8, C9 | W2 |
| C5 | W4 (C5), W6 (C5b) |
| C7 | W5 |
| D1 | W2 |
| D2 | W4 |
| D3 | W2 (D3a), W3 (D3b) |
| D4 | W2 (D4a), W4 (D4b) |
| D5 | W2 (D5a), W4 (D5b) |
| E1 | W1 (E1a), W2 (E1b), W3 (E1c), W4 (E1d), W5 (E1e) |
| E2 | W2 (E2b), W5 (E2a) |
| E3 | W1 (E3a), W4 (E3b) |
| E4 | W5 |
| E5 | W1 (E5a), W2 (E5b), W3 (E5c), W4 (E5d) |
| F1 | W1 (F1a), W4 (F1b) |
| F2, F6 | W2 |
| F3 | W4 |
| F4 | W4 (F4a), W5 (F4b) |
| F5 | W3 |
| F7 | W3 (F7a), W4 (F7b), W5 (F7c) |
| F8 | W5 |
| F9, F10 | W3. New: small items from the detailed reports |
| F11 | W4. New: small items from the detailed reports |
| F12 | W5. New: small items from the detailed reports |
| H1, H2, H3, H6 | W1 |
| H4 | Owner |
| H5 | W3 |
| H7 | W2 (H7a), W5 (H7b) |
| H8 | W1 (H8a, H8b), W6 (H8c), owner (H8d) |
| H9 | W1 (H9), W5 (H9b). New: small item from the detailed reports |
| O1 (STE) | W0, then each package. W7 checks it |
| O2 (release tag) | W0, then W1 (O2a), W4 (O2b), W5 (O2c) |
| O3 (sync skill) | W0 |

## Status

The pull request "Fix the site review issues" completes this plan. Q1, Q2 and Q3 use the recommended answers. C4 and E2b have one part that was not reproduced.

| ID | Status | Result | Commits |
| --- | --- | --- | --- |
| A1 | Done | `compinit` is now in `~/.zshrc`, before the source block | `30fa36a` |
| A2a | Done | The seven global aliases show "Off by default" and the setting | `eebd40b` |
| A2b | Done | A global alias links to its Guide section | `19faf7f` |
| A2c | Done | The three tips show the same setting | `eebd40b` |
| A3 | Done | A step loads the shell again before `zdoctor` | `30fa36a` |
| A4 | Done | Troubleshooting starts with commands that always operate | `ab272e6` |
| A5 | Done | Setup explains update, removal and compatibility | `30fa36a` |
| A6 | Done | Each command that is not read-only has its own caution | `fdf756f`, `683893f` |
| A7 | Done | Complete in shell release `v2026.12.23` | `fde59bb` |
| A8 | Done | `commandLabel()` supplies the name that a user types | `bbe80f4` |
| A8a | Done | The lists show that name | `8761cb0` |
| A8b | Done | The command pages show that name | `19faf7f`, `fdf756f` |
| A8c | Done | The home index shows that name | `809be58` |
| A9a | Done | `peek` and `bcat` data agree with the shell code | `5b1a79a` |
| A10 | Done | The site shows the full help text of seven more commands | `2235eb5` |
| A11 | Done | The parser reads "(default)" | `7cb9873` |
| B1 | Done | The selected row stays in place when the open row closes | `acd545b` |
| B2 | Done | Search, open row and position stay after Back and reload | `ff224b4`, `2995e38`, `decf993` |
| B3 | Done | Tab in the header does not move the page | `f8cf623` |
| B4 | Done | A page change fades in place | `1926bb9` |
| B5 | Done | A section link during a search opens the correct position | `53417e1` |
| B6 | Done | Back and reload do not scroll smoothly. Only a short move does | `f8cf623`, `078c07a` |
| B7 | Done | Clicks during a page change operate | `1926bb9`, `af19150`, `c170122` |
| B8 | Done | The first visit to a section link stops at the heading | `53417e1` |
| B9 | Done | The number of visible rows stays | `ff224b4` |
| B10a | Done | A visible block does not animate | `1bac69d` |
| B10b | Done | A held key scrolls instantly | `6f9234b` |
| B11a | Done | The progress line waits 200ms | `21995d2` |
| B11b | Done | List chevrons and panels use the shared motion | `3a32550` |
| B11c | Done | Guide chevrons use the shared motion | `772a606` |
| B11d | Done | The home page has one quiet entrance | `4e8e66e`, `807069c`, `67e876c` |
| C1 | Done | Text that the user types before the code loads stays | `ff224b4` |
| C2 | Done | URL updates have a rate limit | `ff224b4` |
| C3 | Done | Name matches come first | `c0f971c` |
| C4 | Done | Synonyms and an answer to an empty search. "go back", "untar" and "large files" already operated: not reproduced | `c0f971c` |
| C5 | Done | Full words and headings come first in the Guide search | `a3fd5bd`, `c69b610` |
| C5b | Done | `####` headings are in the search index | `228cc1c` |
| C6 | Done | The unfiltered list does not flash | `ff224b4` |
| C7 | Done | `/`, Ctrl+K and Command+K operate on the home page | `122ad0e` |
| C8 | Done | "Search all categories" keeps the text | `c0f971c` |
| C9 | Done | Each word has a highlight, and long text wraps | `c0f971c`, `98054e8` |
| D1 | Done | The menu stays below the header | `3a32550` |
| D2 | Done | Tables on a phone show both columns | `39e14c6` |
| D3a | Done | List controls have 44px touch targets | `3a32550` |
| D3b | Done | Buttons have 44px touch targets | `2a76f8d` |
| D4a | Done | On a touch device, focus moves the field below the header | `6f9234b` |
| D4b | Done | The same for the Guide search | `dc014b0` |
| D5a | Done | Menus fit their content | `3a32550`, `98054e8` |
| D5b | Done | "Browse the Guide" keeps its width | `772a606` |
| E1a | Done | Focus is visible in forced colors: site shell | `709a3e7` |
| E1b | Done | The same: lists | `3a32550` |
| E1c | Done | The same: buttons | `2a76f8d` |
| E1d | Done | The same: Guide | `aad0b98` |
| E1e | Done | The same: home and setup pages | `5c8378c`, `3dbb109` |
| E2a | Done | The random tip button keeps the focus | `807069c` |
| E2b | Done | The lists keep the focus. Escape in a menu already operated: not reproduced | `6f9234b` |
| E3a | Done | The ring has the full color | `709a3e7` |
| E3b | Done | Guide rings are not cut | `aad0b98` |
| E4 | Done | WCAG text spacing does not cut the title | `4e8e66e`, `9334cf1`, `807069c` |
| E5a | Done | `aria-current="true"` on subpages | `709a3e7` |
| E5b | Done | `j` and `k` operate only in the list. The count is spoken after a delay | `3a32550`, `6f9234b` |
| E5c | Done | Each button name contains its command | `2a76f8d`, `fdf756f` |
| E5d | Done | Only tables and code that scroll are Tab stops | `53417e1`, `39e14c6` |
| F1a | Done | An option in inline code stays on one line | `7fd2b18`, `632f7c3` |
| F1b | Done | The same in Guide tables | `39e14c6` |
| F2 | Done | The category sequence is the same on each page | `8761cb0` |
| F3 | Done | The outline marks the current section | `53417e1` |
| F4a | Done | The Guide links to the setup pages | `772a606` |
| F4b | Done | The 404 page has a search and more links | `9334cf1`, `ab272e6` |
| F5 | Done | The incorrect copy button is gone | `fdf756f` |
| F6 | Done | Commands have a useful sequence | `8761cb0` |
| F7a | Done | Cautions have a warning color. Tools are in one row | `485424d`, `fdf756f`, `566443d` |
| F7b | Done | The Guide has the width of the other pages | `772a606` |
| F7c | Done | Setup lines stop at the edge of the text | `15d9674` |
| F8 | Done | The home page says what the site is about | `67e876c` |
| F9 | Done | Each command is in a related list | `19faf7f` |
| F10 | Done | "Search" and "Packages" replace the old names | `566443d` |
| F11 | Done | `/` and Escape keep the position of the reader | `dc014b0` |
| F12 | Done | The tip and the command names have links | `809be58`, `807069c`, `bf77a6e` |
| H1 | Done | A print stylesheet | `3aaf81a` |
| H2 | Done | Cache headers for HTML | `6879b21` |
| H3 | Done | Fallback fonts with measured dimensions, and fixed text widths | `e067ba1`, `e807ed4` |
| H4 | Remaining | Owner: HSTS in Cloudflare |  |
| H5 | Done | Command pages have useful titles | `19faf7f` |
| H6 | Done | A theme choice applies to all open tabs | `c98db68` |
| H7a | Done | All tips show without JavaScript | `8761cb0` |
| H7b | Done | Controls that need JavaScript are hidden without it | `358d951`, `09ec4f2` |
| H8a | Done | Headers for the share image and `pages.dev` | `6879b21` |
| H8b | Done | The 404 page has `noindex` and no canonical link | `6879b21` |
| H8c | Done | Symbol commands have readable URLs and 301 redirects | `b5e41b8` |
| H8d | Remaining | Owner: one of the two Cloudflare analytics scripts |  |
| H9 | Done | The page title does not fade on the first load | `e067ba1` |
| H9b | Done | The home title is in the first frame | `4e8e66e`, `67e876c` |
| O1 | Done | STE guide, documents and one name for each item | `6747152`, `cea7bd9`, `faf1e1e`, `7d21b19` |
| O1a | Done | STE: site shell | `9d42cc1`, `31f1197` |
| O1b | Done | STE: lists | `8761cb0` |
| O1c | Done | STE: command pages | `19faf7f`, `fdf756f` |
| O1d | Done | STE: Guide interface | `9d0d1ea` |
| O1e | Done | STE: home and setup pages | `67e876c`, `9334cf1`, `30fa36a`, `ab272e6` |
| O2 | Done | The sync documents only a release tag | `cb91f93`, `fab291b` |
| O2a | Done | The footer names the release | `9d42cc1` |
| O2b | Done | The Guide names the release | `9d0d1ea` |
| O2c | Done | The install command uses the release tag | `30fa36a` |
| O3 | Done | The sync skill selects the latest release | `94f658e` |

Remaining for the owner: H4, H8d, and the related changes of B3, B6 and E3 for the Blog and Portfolio.

## Start text for an agent

The lead gives this text to each agent and replaces the words in capital letters:

> Do package WN in `docs/plan/site-fix-plan.md`. Work only in WORKTREE. Read "Shell release", the rules, the contracts and your package first. Change only the files that the package lists. Set `ZSH_CONFIG_DIR` to CLONE and use the lock file LOCK. Do not push, and do not open a PR. Give me the final report that rule 18 describes.
