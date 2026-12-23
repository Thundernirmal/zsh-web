---
name: shell-sync
description: Sync the reference data of the site to the latest release tag of the Zsh repository, and prove the result. Run `npm run sync`, read each generated change, run all static and browser checks, look at the UI on desktop and phone widths, and correct what you find, in small local commits. Ask the user before you push or open a pull request. Use this skill when the user asks to sync, update or bump the shell snapshot, or to document a new Thundernirmal/zsh release.
---

# Sync the shell snapshot

Update `src/data/` and `src/content/docs/docs/` to the latest release tag of Thundernirmal/zsh. Prove that the site operates and looks correct. Then give the user a branch with small commits that you examined.

Read `AGENTS.md` and `README.md` first. Their rules for generated files, commits, budgets, hydration and Guide snapshots apply here. This skill adds the sequence of the work.

## Rules

- **Work locally until the user says yes.** Do not run `git push`, open a PR, write a comment on GitHub or start a workflow before the user approves in step 9. One approval is for this branch and one time only. A later change needs a new approval.
- **Do not change a generated file by hand.** Correct the shell source, `src/lib/guide-topics.mjs` or the extractor, and run `npm run sync` again. Do not change only the SHA in `source.json`.
- **Document only a release.** The site documents the latest release of the shell repository, not a newer commit of `master`. Drafts and prereleases are not releases. `npm run sync` stops if the source commit has no release tag.
- **Do not use or change `~/.config/zsh`.** It is the live shell configuration of the user, and it can contain commits that are not in a release. Work only from the temporary clone of step 1.
- **Do not change the shell repository.** If its `GUIDE.md`, registry or tips are incorrect, stop and tell the user. The repair needs a new shell release. Then sync again to that release.
- **Do not make a check weaker to get a pass.** Do not skip a test, use `--no-verify`, relax an assertion or increase a budget silently. An increase of a budget must be its own `perf(budget)` commit with the measured values. Tell the user about it in step 9.
- **Make one commit for each subject.** Each message describes each change of behavior in the commit. Do not make one large commit.
- **Keep each finding.** Correct it in a commit, or tell the user in step 9.

## 1. Get the latest shell release

Find the tag of the latest release. This command ignores drafts and prereleases:

```bash
TAG=$(gh release view -R Thundernirmal/zsh --json tagName --jq .tagName)
git fetch origin
git show origin/main:src/data/source.json   # "release" is the release that the site documents now
```

If the two tags are the same, there is nothing to sync. Say so and stop. Do this check before you make a branch or a clone.

Then clone the tag into a new temporary directory. Do not use a shallow clone, because step 3 needs the history:

```bash
TMP=$(mktemp -d)
SRC="$TMP/zsh"
git clone --branch "$TAG" https://github.com/Thundernirmal/zsh.git "$SRC"
git -C "$SRC" status --short                      # must print nothing
git -C "$SRC" tag --points-at HEAD                # must contain $TAG
git -C "$SRC" log --oneline "$TAG"..origin/master   # commits after the release
echo "$TAG $TMP $SRC"                             # record the values
```

If `master` has commits after the tag, tell the user in step 9. Do not sync these commits.

Each shell call can start with an empty environment. Set `TAG` and `SRC` again from the recorded values when you need them. Set `ZSH_CONFIG_DIR="$SRC"` for each `npm run sync`, `npm run verify` and `npm test`. Without it, these commands read `~/.config/zsh`.

## 2. Make a branch from the remote main

Work in this checkout on a new branch. Do not make a worktree.

```bash
git status --short          # must print nothing; otherwise stop and ask
git fetch origin
git switch --no-track -c "sync/shell-$TAG" origin/main
npm ci                      # if npm reports EALLOWSCRIPTS: env -u npm_config_allow_scripts -u NPM_CONFIG_ALLOW_SCRIPTS npm ci
npx playwright install chromium firefox webkit
```

`--no-track` is important. If a branch tracks `origin/main`, a plain `git push` can push to `main`. If the branch name exists, stop and ask. Do not delete that branch or use it again.

`npm ci` applies `package.json#engines`. If the installation is successful, the Node.js version is correct, also if it is not the version in `.nvmrc`. If the check of the version fails, stop and ask. Do not change a version.

## 3. Read the shell change before the sync

```bash
OLD=$(node -p "require('./src/data/source.json').commit")
git -C "$SRC" log --oneline "$OLD..$TAG"
git -C "$SRC" diff --stat "$OLD..$TAG"
git -C "$SRC" diff "$OLD..$TAG" -- GUIDE.md lib/command-registry.zsh lib/tips-catalogue.zsh
```

Write down what must change on the site:

- `##` and `###` sections of the Guide that are new, moved, removed or have a new name
- New or changed commands and their tools
- New tips
- Moved files that a link of the Guide uses

Compare the generated diff with this list in step 5.

## 4. Make the necessary commits, then the snapshot commit

Run `ZSH_CONFIG_DIR="$SRC" npm run sync`. If it fails, or if the output needs a change in a different file, do these steps:

1. Remove the generated output with `git restore --staged --worktree src/data src/content/docs/docs`. Then run `git clean -fd src/content/docs/docs`.
2. Make the correction in its own commit.
3. Run the sync again.

These commits are usual. Give each one its tests:

- `feat(docs)` or `fix(docs)`: the map in `src/lib/guide-topics.mjs`, for `##` sections that are new, removed or have a new name.
- `fix(sync)`: a correction of the extractor, with tests in `scripts/*.test.mjs`. New syntax, availability checks, tip formats or categories in the shell can make this necessary.
- `perf(budget)`: only if step 6 shows that correct content is larger than a budget. Give the values before and after, and the reason, in the message.

Then commit **only** the generated files as `chore(sync): update shell snapshot to <tag>`. In the body, give a summary of the shell changes for each topic. Also list the new tips, the new headings and the changed tools of commands.

A commit before the snapshot can fail `sync:check`, because the data still describes the old source. This is correct. Each of these commits must pass `npm run test:extract`, `npm run lint` and `npm run check`. The last commit of the branch must pass all checks.

## 5. Examine the generated diff

Read the full diff of the snapshot commit. Compare it with the list of step 3:

- `source.json`: the repository, the release tag, the full SHA and the source date are correct.
- `commands.json`: compare `requires` and `optional` of each changed command with the shell code. If the code only reports a missing tool and continues, the tool is optional. If the code uses the first available tool from a list, the data lists all of them. Examine the categories, the availability and the notes. Make sure that no other command changed.
- `tips.json`: new tips have a correct category and command link. No tip is missing or occurs two times.
- `src/content/docs/docs/*.md`: new sections are on the correct topic page, and links to the repository have the new SHA. The links between topics, the file paths and the images operate. Sync does not check each link.
- `docs-links.json`: each new heading has its topic. A heading with a new name breaks old public `/docs/#heading` links, and so does a new sequence of equal headings. Tell the user in step 9 if an old link needs a rule.
- `docs-search.json`: the index contains the new text.

If something is incorrect, go back to step 4. Correct the map or the extractor, not the generated file.

## 6. Run the automated checks

```bash
export ZSH_CONFIG_DIR="$SRC"
npm run verify     # extract tests, sync:check, lint, knip, astro check, build, budgets
npm run test:e2e   # rebuild plus the full Playwright matrix
```

The two commands must pass at the last commit of the branch. Record the exact totals for the PR body: passed, skipped, and the reason for each skip. If a check fails, find the cause. Correct it in a commit or report it. Do not only run it again until it passes.

If a browser test fails, run only that test some times. This shows if the failure is real or if the test is unstable:

```bash
npx playwright test <spec> -g "<test title>" --project=<project> --repeat-each 5
```

- **It fails each time:** the failure is real. Find the cause and correct it in a commit.
- **It fails only sometimes, and the sync did not change its subject:** the test is unstable. Do not correct it on this branch, change the number of retries or make a different checkout to compare. Report the name of the test, the browser and the failure rate in step 9.

## 7. Look at the site

The tests do not find each problem. Look at the site as a reader does. Serve the production build:

```bash
npm run build
npm run preview -- --host 127.0.0.1 --port 4321   # run in the background
```

Use the Playwright MCP tools (`browser_navigate`, `browser_resize`, `browser_snapshot`, `browser_take_screenshot`, `browser_evaluate`, `browser_press_key`, `browser_console_messages`). Keep the screenshots in `.playwright-mcp/`, which Git ignores. If these tools are not available, do not do this step, and tell the user in step 9. To compare, use the live site, https://zsh.nirmalkatariya.com, which shows `main`.

**Pages**: `/`, `/get-started/`, `/commands/`, the page of each changed command, `/tips/`, `/docs/`, each topic page, `/troubleshooting/` and `/404.html`.

**On each page at 1280px and 375px**, run this check and look at a screenshot. Use also 320px for a page with new code or a new table:

```js
() => ({
  overflow: document.documentElement.scrollWidth > window.innerWidth,
  h1: document.querySelectorAll('h1').length,
  headingSkips: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
    .map((h) => +h.tagName[1])
    .filter((level, i, all) => i > 0 && level > all[i - 1] + 1).length,
  internalLinks: [...new Set([...document.querySelectorAll('a[href^="/"]')].map((a) => a.pathname))],
})
```

The correct result is no overflow, one `h1`, no missing heading level and no console error. Collect the internal links of all pages. Make sure that each one returns 200 from the preview server.

**Checks for the change**:

- New sections are easy to read on a phone. Code scrolls in its block, and a table does not make the page wider.
- The Guide search finds the new text. The arrow keys and Enter operate in the results. `/` moves the focus to the search, Ctrl+K selects the query, and Escape removes it.
- `/docs/#<heading>` opens the correct topic and heading for each new or moved heading.
- Changed commands show the correct tools, descriptions and examples on `/commands/` and on their own page. The filters and the search find them.
- New tips show on `/tips/` and in the random tips. The copy button operates and gives a message.
- The skip link operates, and the focus is visible in the changed areas.

Correct each visual problem in its own `fix(...)` commit with a browser test. The test must examine the real DOM or focus. The tests wait for hydration with `expect.poll`; do the same. Then do steps 6 and 7 again for the changed areas.

## 8. Do the last checks

- `ZSH_CONFIG_DIR="$SRC" npm test` passes at the last commit of the branch.
- `git status` is clean. Git tracks no screenshot, report or temporary file.
- `git log --oneline origin/main..HEAD` shows one subject for each commit. For each commit, `git show --stat <sha>` agrees with the message. There is no unknown file and no old value that came back.

Write the PR in the format of earlier sync PRs, for example [Thundernirmal/zsh-web#21](https://github.com/Thundernirmal/zsh-web/pull/21). Use a file outside the repository, for example `/tmp/sync-<tag>-pr.md`:

- A first line with a link to the shell release `<tag>`, its commit and its date.
- **User-facing changes**: one line for each visible change, with the type of the commit that contains it.
- **Non-visible changes**: budgets with their values, and changes of the extractor and the tests.
- **Verification**: the totals of `npm test`, the reason for each skip, the unstable tests of step 6, and the widths and pages that you looked at.

## 9. Ask before you publish

Stop and show the user:

1. The commit list (`git log --oneline origin/main..HEAD`) with one line for each commit.
2. The totals of `verify` and the browser tests, and a summary of step 7 with the important screenshots.
3. Each item that needs a decision: budgets, old links that stop, unstable tests, problems in the shell repository, commits on `master` after the release, and doubts.
4. The title and the body of the PR.

Then ask: **"Push `sync/shell-<tag>` and open the PR against `main`?"** Use the AskUserQuestion tool if it is available. If not, ask in text. Then end your turn. Do not push in the same turn as the question.

Only after a clear yes:

```bash
git push -u origin sync/shell-<tag>
gh pr create --base main --head sync/shell-<tag> --title "Sync shell snapshot to <tag>" --body-file /tmp/sync-<tag>-pr.md
```

If the environment has a tool that links a pull request, register the URL. Give the user the URL. Do not merge, force-push or delete the branch if the user does not ask. If the user asks for changes, make new commits, run the related checks and ask again.

At the end, delete the temporary directory of step 1. Write the recorded path in full in the `rm -rf` command. Do not use a variable, because an empty variable can delete the incorrect directory. Do this also if the sync stops early.
