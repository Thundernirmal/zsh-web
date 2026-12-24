# Audit of the three sites: results for the shell site

This report gives the defects of the shell site that have Medium severity. The audit found no defect of High severity.

- **Date:** 23 and 24 December 2026
- **Commit:** `1c16f0a` on `main`
- **Shell release in the data:** `v2026.12.23`
- **Other sites in the audit:** the blog (`6d60fcb`) and the portfolio (`5909b77`)

This branch adds only this report. It does not change the code of the site.

## Summary

The IDs that start with `C` are for defects that are on more than one site. The report of each site uses the same `C` IDs.

| ID | Defect | Type |
| --- | --- | --- |
| [C-02](#c-02-outside-links-open-in-different-ways) | Outside links open in different ways | Inconsistency |
| [C-03](#c-03-the-names-of-the-sites-use-two-different-apostrophes) | The names of the sites use two different apostrophes | Inconsistency |
| [S-01](#s-01-forward-shows-the-wrong-section-in-the-guide) | Forward shows the wrong section in the Guide | Bug |
| [S-02](#s-02-links-in-the-same-page-lose-the-state-of-a-list) | Links in the same page lose the state of a list | Bug |
| [S-03](#s-03-the-search-does-not-find-the-labels-that-the-page-shows) | The search does not find the labels that the page shows | Bug |
| [S-04](#s-04-an-empty-result-suggests-a-wrong-command) | An empty result suggests a wrong command | Bug |
| [S-05](#s-05-the-home-page-moves-when-the-font-arrives) | The home page moves when the font arrives | Performance |
| [S-06](#s-06-the-focus-ring-has-the-same-color-as-the-primary-button) | The focus ring has the same color as the primary button | Accessibility |
| [S-07](#s-07-the-line-below-the-header-is-always-visible) | The line below the header is always visible | Inconsistency |
| [S-08](#s-08-the-interactive-terminal-badge-does-not-show) | The "Interactive terminal" badge does not show | Data |
| [S-09](#s-09-the-caution-for-extract-omits-the-loss-of-files) | The caution for `extract` omits the loss of files | Data |
| [S-10](#s-10-the-sync-drops-the-help-text-of-14-commands) | The sync drops the help text of 14 commands | Data |

C-02 and C-03 need a decision before a change. C-03 and S-07 are at the lower limit of Medium, because they change only the appearance.

## Method

1. Fifteen reviews examined the three sites. They included the code, the styles, the content, the tools and the browsers.
2. The browser reviews used Chromium 161, Firefox 162 and WebKit 27.2 on local builds. Some checks also used the production sites.
3. A second check repeated each defect in this report, or read its cause in the code again.
4. Equal defects from different reviews became one entry.

The results of the usual checks at `1c16f0a` are:

| Check | Result |
| --- | --- |
| `npm run build` | 72 pages, no error |
| Lint, dead code, budget and `sync:check` | No error |
| `npm run test:extract` | 50 tests passed |
| `npm audit` | No known vulnerability |
| Browser tests | 1200 passed, 10 skipped, 2 failed |

The two browser tests that failed do not show a defect of the site:

- `home/tip.core.spec.ts:82` failed one time in mobile WebKit, when the computer had a high load. It then passed 10 of 10 times.
- `guide/search.core.spec.ts:217` fails in 3 of 10 runs in desktop Firefox. Refer to [Unstable test](#unstable-test).

## How to do the steps

Build the site, then start the preview:

```sh
npm ci
npm run build
npx astro preview --ignore-lock --host 127.0.0.1 --port 4511
```

The steps below use paths on that server.

## Defects on more than one site

### C-02: Outside links open in different ways

- **Severity:** Medium
- **Sites:** The shell site and the blog are wrong. The portfolio uses one rule.

**Evidence.** The portfolio opens each outside link in a new tab. It shows an arrow and has hidden text for screen readers. The shell site does not have one rule:

| Link | File | New tab | Arrow |
| --- | --- | --- | --- |
| Repository, on the home page | `src/pages/index.astro:53` | Yes | No |
| Repository, in the footer | `src/components/layout/Footer.astro:23` | Yes | Yes |
| Shell release, in the footer | `src/components/layout/Footer.astro:39` | No | No |
| Shell release, in the Guide | `src/layouts/DocsLayout.astro:76` | No | No |
| Source of a command | `src/components/CommandDetails.tsx:393` | No | No |
| fzf | `src/pages/get-started.astro:31`, `src/pages/troubleshooting.astro:53` | No | No |
| Nerd Fonts | `src/pages/troubleshooting.astro:67` | No | No |

**Impact.** A user cannot know if a link keeps the page open. Two links in the same footer go to the same repository, but they open in different ways.

**Steps.**

1. Open `/`.
2. Click the repository link in the text of the page. It opens a new tab, but it has no arrow.
3. Click the link to the shell release in the footer. It replaces the page.

**Fix.**

1. Select one rule for the three sites.
2. Write the rule in the "Shared UI" section of the three `AGENTS.md` files. That section must stay identical.
3. Apply the rule to each link in the table.
4. Add a test that finds each outside link and checks the rule.

If the rule is a new tab, add the arrow and the hidden text together. The blog has a test that makes these three items necessary.

### C-03: The names of the sites use two different apostrophes

- **Severity:** Medium, at the lower limit
- **Sites:** The blog uses `’`. The shell site and the portfolio use `'`.

**Evidence.** The blog changed its name to "Nirmal’s Notes" in `6d60fcb`. The shell site is still "Nirmal's Shell". The straight mark is in these places:

- the title and `og:site_name` in `src/layouts/Layout.astro`
- the `h1` in `src/pages/index.astro`
- the picture `public/og-image.png`

**Impact.** The names are the largest text on the two home pages. At that size, the difference is easy to see.

**Steps.** Open `/` on the shell site and on the blog, and compare the two titles.

**Fix.** Select one mark for the three sites. If the mark is `’`, do these steps in the shell site:

1. Change the name in the three places above.
2. Change the three tests that contain the name.
3. Make the social picture again.

If the mark is `'`, the shell site needs no change.

## Defects of the shell site

### S-01: Forward shows the wrong section in the Guide

- **Severity:** Medium
- **Browsers:** Chromium. Firefox and WebKit are correct.

**Evidence.** After Back and Forward between two sections of `/docs/packages/`, the address is correct, but the position is not. The last check gave these positions in 3 of 3 runs for each browser:

| Browser | Address after Forward | Position after Forward |
| --- | --- | --- |
| Chromium | `#check-and-upgrade-backends` | 258, the position of the first section |
| Firefox | `#check-and-upgrade-backends` | 2067, correct |

The first review found the same defect in 9 of 9 runs with a different section, and one time on the production site.

**Cause.** `src/lib/scroll-positions.ts:109` saves the old position in a `popstate` listener with `capture`. The comment says that `capture` puts the listener before the router. In Chromium 161, that is not correct for listeners on `window`. A page with two listeners gave this sequence:

| Browser | First | Second |
| --- | --- | --- |
| Chromium 161 | bubble, registered first | capture, registered second |
| Firefox 162 | capture, registered second | bubble, registered first |
| WebKit 27.2 | capture, registered second | bubble, registered first |

Thus the router scrolls first in Chromium. The listener then saves the new position for the old entry.

**Impact.** The address names one section and the page shows a different section. This occurs in the Guide, where the list of sections is a primary control.

**Steps.**

1. Open `/docs/packages/` in Chromium, in a window of 1440 by 800.
2. In the list of sections, click the first link. Then click a link that is much lower.
3. Press Back. The position is correct.
4. Press Forward. The address changes, but the page does not move.

**Fix.**

1. Register the listener that saves the position before the router starts, for example from the inline script in the head. As an alternative, save the position while the entry is on the screen, and do not read `scrollY` in `popstate`.
2. Correct the comment in `src/lib/scroll-positions.ts`.
3. Add a Chromium test for this sequence: section, section, Back, Forward. The Forward test in `sections.core.spec.ts` does not find this defect.

### S-02: Links in the same page lose the state of a list

- **Severity:** Medium
- **Browsers:** Chromium in the last check. The first review also saw part 1 in Firefox and WebKit.

"Back to top" and the skip link go to a position in the same page. Two causes make them lose the state of the page.

**Evidence, part 1: the tips.** The number of open tips goes back to 24. In the last check, the height of `/tips/` was 2482, then 4427 and 6372 after two clicks on "Show 24 more tips". After "Back to top", it was 2482 again. In `src/hooks/useListState.ts:147-156`, the `popstate` listener reads `count` from `history.state.list` (line 72). A new entry has no `list`, thus `count` gets its initial value.

**Evidence, part 2: the full page.** After a filter, an open row or a query in the Guide, the router gets the page again and replaces it:

| Page | Page requests after "Back to top" | Page swaps |
| --- | --- | --- |
| `/commands/` | 0 | 0 |
| `/commands/` with "git" in the search field | 1 | 1 |

`src/hooks/useListState.ts:88` and `src/components/docs/search.ts:72` change the query with `history.replaceState`. The router compares the link with its own last URL, which has the old query. Thus it does not know that the link is for the same page.

`src/components/docs/search.ts:166-193` contains a correction for this problem. That correction applies only to links in `[data-docs-layout]`. The skip link and "Back to top" are not in that element.

**Impact.**

- The user must open the tips again.
- The jump has no smooth movement, and the list is hidden for some frames.
- The open "On this page" list in the Guide closes.
- If there is no network connection, the link fails.

**Steps for part 1.**

1. Open `/tips/`.
2. Click "Show 24 more tips" two times. The page shows 72 tips.
3. Click "Back to top". The page shows 24 tips.

**Steps for part 2.**

1. Open `/commands/` and open the network panel of the browser.
2. Type `git` in the search field, then scroll down.
3. Click "Back to top". The browser requests the page again.

**Fix.**

1. Handle links to the same document in one shared place, if the path and the query are equal to `location`.
2. Keep the current `count` for a new entry, and write it to that entry.
3. Remove the correction for the Guide if the shared code replaces it.
4. Add a test for the tips near the test for an open command in `state.core.spec.ts:187-193`.
5. Add a test that "Back to top" makes no page request when a filter is on.

`tests/e2e/shell/footer.core.spec.ts:12,16` requires `#top` in the address. Keep that behavior, or change the test in the same commit.

### S-03: The search does not find the labels that the page shows

- **Severity:** Medium

**Evidence.** The rows and the filter show "Subcommand", but the search uses the internal word `action`:

| Address | Results |
| --- | --- |
| `/commands/?q=subcommand` | 0 |
| `/commands/?q=action` | 5, with no "Match:" note |
| `/tips/?q=Shell%20behavior` | 0, but the category has 3 tips |
| `/tips/?q=FZF%20%26%20Zoxide` | 0, but the category has 4 tips |

- `src/lib/command-search.ts:29` puts the raw `command.type` in the index.
- `src/components/SearchCommands.tsx:56-60` contains the labels that the user sees.
- `src/components/TipsExplorer.tsx:44` puts the internal key of the category in the index.

**Impact.** A user types a word from the page, and the page says that there is no result.

**Steps.** Open `/commands/?q=subcommand`, then open `/commands/?q=action`.

**Fix.**

1. Put the visible labels (`typeLabels` and `categoryLabels`) in the text that the search uses.
2. Do the same in `matchingDetailSections` and `matchRank` for the commands, and in `tipSearchText` for the tips.
3. Remove the internal word `action` from the index.
4. Add a test for each label.

### S-04: An empty result suggests a wrong command

- **Severity:** Medium

**Evidence.** `/commands/?q=upkg&cat=meta` shows this text: "There is no result for “upkg”." It then asks: "Did you mean “npkg”?" But `/commands/?q=upkg` has 2 results, and `upkg` is a real command. There are 14 pairs of a correct command name and a filter that get a "correction".

- `src/components/SearchCommands.tsx:168-174` makes the suggestion from the filtered commands only.
- `src/components/SearchCommands.tsx:391` shows the text, and does not mention the filter.

The tips page is correct. It gives the number of matches in other categories, and has a button to search all categories (`src/components/TipsExplorer.tsx:236-251`).

**Impact.** A user with the correct name gets the name of a different package manager.

**Steps.** Open `/commands/?q=upkg&cat=meta`, then remove the category filter.

**Fix.**

1. If `matches` is not empty, show the number of matches that the filters hide.
2. Add a button that clears the type and the category, as on the tips page.
3. Show a suggestion only if `matches` is empty.
4. Add a test for `?q=upkg&cat=meta`.

### S-05: The home page moves when the font arrives

- **Severity:** Medium
- **Limit:** A total layout shift of less than 0.1 is "good".

**Evidence.** The test held the font files back, and measured the layout shift of `/`:

| Width | Shift | Width | Shift |
| --- | --- | --- | --- |
| 320 | 0.165 | 402 | 0.088 |
| 360 | 0.188 | 412 | 0.217 |
| 375, 390, 393 | 0.003 | 414 | 0.218 |
| 384 | 0.202 | 430 | 0.139 |
| | | 440 | 0.238 |

On the production site at 412px, 1 of 3 first loads had a shift of 0.2176.

**Cause.** The fallback font is approximately 3% wider than the web font (`size-adjust: 96%`, `src/styles/tokens.css:29`). The title has a size of `min(18cqi, 5.5rem)` (`src/styles/home.css:29`) and fills almost all of its line. Thus the title has two lines in the fallback font and one line in the web font.

**Impact.** On a slow connection, the first screen moves up by one title line on usual phone widths.

**Steps.**

1. Open `/` in a window that is 412px wide.
2. Delay each `.woff2` file by 1.5 seconds, for example with `page.route` in Playwright.
3. Read the `layout-shift` entries.

**Fix.**

1. Change `size-adjust` of the condensed face to `93%`. In the test, the title had one line at each width.
2. Examine 402px and 430px separately. With 93%, they still had 0.088 and 0.122, because other text moves.
3. Add a test with late fonts at some of these widths.

The test computer used Liberation Sans, which has the widths of Arial. The fonts of Android and iOS were not in the test.

### S-06: The focus ring has the same color as the primary button

- **Severity:** Medium

**Evidence.** The ring is 3px of `--ring`, without a space between it and the button (`src/components/ui/button.tsx:6`). Each pixel from the edge of the ring to the button has the same color:

- Latte: `rgb(114, 47, 202)`
- Mocha: `rgb(203, 166, 247)`

Thus the button only looks 3px larger. This applies to "Get started" and "Show random tip" on `/`, and to "Return home" on the 404 page. The blog has a space of 2px, and the portfolio has a space of 3px.

**Impact.** A keyboard user cannot easily see that the primary button has the focus. The ring exists, thus this is not a clear failure of WCAG 2.4.7.

**Steps.** Open `/`, press Tab until the focus is on "Get started", and compare it with the secondary button.

**Fix.** Add these classes to the `default` variant, as on the blog:

```text
focus-visible:ring-offset-2 focus-visible:ring-offset-background
```

Make sure that the focus tests in `details/controls.desktop.spec.ts` and `shell/focus.a11y.spec.ts` still pass.

### S-07: The line below the header is always visible

- **Severity:** Medium, at the lower limit. One review gave it Low.

**Evidence.** At the top of an inner page in Mocha, the bottom border of the header has these colors:

| Site | Color at position 0 |
| --- | --- |
| Shell | `rgb(49, 50, 68)` |
| Blog | Transparent |
| Portfolio | Transparent |

The two other sites show the line only after the user scrolls. The shell site hides it only on the home page (`src/components/layout/Header.astro:17-18`). `AGENTS.md` does not record this as an exception.

**Impact.** The shared header looks different on each inner page when a user goes from one site to another.

**Steps.** Open `/commands/`, and compare its header with the header of `/blog/` on the blog.

**Fix.** Show the line only after the user scrolls, as on the other sites. As an alternative, record the exception in `AGENTS.md`.

### S-08: The "Interactive terminal" badge does not show

- **Severity:** Medium

**Evidence.** `scripts/extract.mjs:565` looks for `requires an interactive terminal`. The shell release now prints a different sequence of words:

- `fkill: an interactive terminal is required` (`lib/functions-system.zsh:127` in the shell repository)
- `fbr: an interactive terminal is required` (`lib/functions-git.zsh:237` in the shell repository)

No command in the data has `interactive`. Thus the badge in `src/components/CommandDetails.tsx:269-272` cannot show. The two commands lost the value in `a7703fe` (14 November 2026). The production page of `fkill` also has no badge.

**Impact.** The pages of `fkill` and `fbr` do not say that the command stops without a terminal. The sync gave no message when it lost this fact.

**Steps.** Open `/commands/fkill/` and find "Interactive terminal". There is no match.

**Fix.**

1. Accept the two sequences of words in `scripts/extract.mjs`.
2. Add an extractor test that `fkill` and `fbr` are interactive.
3. Sync again from the same tag. Refer to [Sequence of the changes](#sequence-of-the-changes).

### S-09: The caution for `extract` omits the loss of files

- **Severity:** Medium

**Evidence.** The caution in `src/lib/command-cautions.ts:10` is only about the removal of the compressed input. It ends with the fact that archives such as `.tar.gz` stay. But `extract` starts `tar` without protection of the files that exist (`lib/functions-files.zsh:145-189` in the shell repository). The Guide gives this caution: "`tar` replaces files that have the same name and does not ask" (`GUIDE.md:771`).

**Impact.** A user can lose files in the current directory. This is the more serious effect of the command, and its page does not contain it.

**Steps.** Open `/commands/extract/`, read the caution, and compare it with the Guide.

**Fix.** Add the fact from the Guide to the caution. This change does not need a sync.

### S-10: The sync drops the help text of 14 commands

- **Severity:** Medium

**Evidence.** `FUNCTION_DOC_HELPERS` in `scripts/extract.mjs:175-188` contains 12 commands. These 14 commands also have help text, but they are not in that list:

- `mkcd`, `peek`, `dusage`, `bigfiles` and `croot`
- `gitcount`, `fbr`, `headers`, `fanprofile` and `ports`
- `weather`, `myip`, `path` and `tips`

The sync does not report them. The command pages thus omit facts, for example:

| Command | Fact that is not on the page |
| --- | --- |
| `dusage`, `bigfiles` | The default path is the current directory, and the default count is 20 |
| `headers`, `weather`, `myip` | The time limits, and the settings `ZSH_HTTP_CONNECT_TIMEOUT` and `ZSH_HTTP_MAX_TIME` |
| `ports` | A number shows one port, and other text filters by the name of the process |
| `fbr` | The meaning of `*` and `[WT]` in the list |

**Impact.** These pages show only a syntax line. The sync can lose new help text in the same way.

**Steps.** Open `/commands/dusage/` and find the default count. Then run `dusage --help` in the shell.

**Fix.**

1. Make the extractor read the help text that is in the function.
2. Report each function that has help text but no documentation.
3. Add an extractor test for the two steps above.
4. Sync again from the same tag, then run `npm run budget`, because 14 pages become longer.

Do not only add names to the list. The extractor stops if the text has no section for commands or options (`scripts/extract.mjs:542-544`).

## Sequence of the changes

1. Make the decisions for C-02 and C-03. They apply to the three sites.
2. Make one change for the two parts of S-02. The parts change the same code path.
3. Make one change to the extractor for S-08 and S-10. Do not change the generated data by hand.
4. For S-08 and S-10, sync again from the tag `v2026.12.23`. If the tag is different, `sync:check` fails.
5. `AGENTS.md` says that only a new release changes the snapshot. Add a line that permits a sync of the same release after a repair of the extractor.
6. If a budget limit must be higher, use a separate commit.
7. Make the social picture last, after C-03.

This site is the reference for some repairs on the blog:

- Clicks during a view transition: `src/lib/theme.ts:127-146`
- Focus in the header: `src/styles/global.css:105-109`
- Color of the primary button below the pointer: `src/components/ui/button.tsx`
- Time in the cache for pages: `public/_headers`

Do not remove these parts before the blog has the same behavior.

## Unstable test

`guide/search.core.spec.ts:217` fails in 3 of 10 runs in desktop Firefox. It gets the position 213 and not 1600. The cause is in the test. An edit and a scroll occur in the same task, and Firefox then moves the page.

A page without code from this site gave the same result in 10 of 10 runs. When the edit and the scroll were in separate tasks, the position was 1600. Put them in separate tasks in the test.

## Items that this report omits

- **Low severity:** These items are not in this report. One example is an old theme in Firefox after Back, when a user changed the theme in a second tab.
- **Rare conditions:** The report omits the defects that occur only with text at 200%.
- **Forced colors:** The report omits one defect of the dark forced colors mode. The matched word in the search results is black on black.

## Items that the audit did not check

- Safari on a Mac or an iPhone. The tests used the WebKit build of Playwright.
- Real phones and real screen readers.
- The dashboard of Cloudflare.
- The complete repairs. The audit tested only the font value in S-05.
