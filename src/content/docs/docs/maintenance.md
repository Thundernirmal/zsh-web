---
title: "Maintenance and checks"
description: "Find the modules, and check your changes to the configuration."
---

## Module layout

`init.zsh` sets the shared shell options. Then it sources the modules in the sequence of their numbers:

| Module | Function |
|---|---|
| `10-history.zsh` | Shared history with 100,000 entries |
| `20-aliases.zsh` | Aliases for navigation, files and Git |
| `25-theme.zsh` | Semantic palette registry, color depth, glyphs and fzf styles |
| `30-zoxide.zsh` | Guarded zoxide start and the fzf check for `zi` |
| `40-fzf.zsh` | fzf validation, integration cache, previews and key bindings |
| `50-completion.zsh` | Small global completion styles |
| `55-ui-helpers.zsh` | Rich output and the plain output that replaces it |
| `60-functions.zsh` | Lazy registration of the general commands, `ztheme`, `upkg`, optional `npkg` and `zdoctor` |
| `62-cgm.zsh` | Optional credential manager for Secret Service |
| `65-help.zsh` | Lazy loader for `zhelp` |
| `66-compdefs.zsh` | Completions for each command. Without `compdef`, it does nothing. |
| `70-globals.zsh` | Optional global aliases for pipes and redirections |
| `80-tips.zsh` | Lazy loader for `tips`, without hooks |

The large implementations are in fixed files below `lib/` and `functions/`. Zsh parses them on first use:

- `functions/ztheme` and `functions/_fbr_format_entry` use autoload.
- `lib/functions-*.zsh` contain the domain loaders for files, system, Git, `upkg` and `npkg`. They also contain the shared fallbacks.
- `lib/theme-*.zsh`, `lib/ui-width-data.zsh`, `lib/command-registry.zsh`, `lib/help-catalogue.zsh` and `lib/tips-catalogue.zsh` contain data and catalogues.
- `lib/query-supervisor.zsh` controls the isolated processes of captured package queries.

`lib/upkg-registry.zsh` is a small list of package managers. `60-functions.zsh` sources it at startup, and `66-compdefs.zsh` uses it again.

## Maintenance and verification

### Documentation ownership

| Document | Content |
|---|---|
| `README.md` | Purpose, five-minute setup, summary of the requirements and links |
| `GUIDE.md` | Complete user reference: behavior, examples, dependencies, safety limits and precautions |
| `docs/style/ste100.md` | Writing guide for all text that a user can read |
| `lib/command-registry.zsh` | Short command records: summary, usage, example and dependency label |
| `lib/help-catalogue.zsh` | The `zhelp` command, its search, its picker and the availability checks |
| `lib/tips-catalogue.zsh` | Short tips for actions that a user can do |

Git history keeps the completed specifications, plans and audits. Keep the current behavior in this Guide. When behavior that a user sees changes, update each related document. For the rules about the website repository (`zsh-web`) and the releases, refer to [`AGENTS.md`](https://github.com/Thundernirmal/zsh/blob/f67deb9f881f87a9e4ed7a60d504b775764cdf52/AGENTS.md).

### Editing rules

- At startup, look for a tool with `(( $+commands[tool] ))`. In a function body, use `command -v ... >/dev/null 2>&1`. Then changes to `PATH` and the fake tools of the tests operate correctly.
- Put a guard and a clean fallback on each external integration. Keep `50-completion.zsh` small. Do not add hooks to `80-tips.zsh`.
- Do not add a plain-text fallback for `cgm`, a completion that reads values, or an export that uses `eval`.
- Be careful with `20-aliases.zsh`, because its changes have a large effect. Keep the native behavior of file commands that can remove data.
- When you update the Unicode data, make the width intervals again with `python3 scripts/generate-width-data.py`.
- Write all text in ASD-STE100. Refer to the [writing guide](https://github.com/Thundernirmal/zsh/blob/f67deb9f881f87a9e4ed7a60d504b775764cdf52/docs/style/ste100.md).

### Required checks

After you edit, run the full test suite:

```sh
zsh scripts/run-tests.zsh
```

`scripts/run-tests.zsh` does these checks:

- Syntax checks of all modules, helper files and scripts
- All Zsh regression suites
- PTY suites for real `fzf`, terminal output, previews, `upkg` times and parallel queries, and `cgm` interruptions. These suites run only when `python3` and `fzf` are available.
- The smoke test of the fixed install path

The CI (`.github/workflows/checks.yml`) runs the core suite. A separate job runs the real fzf tests with each supported fzf release. `skills-lock.json` records only the source of the maintainer skills. It is not a runtime dependency.

These checks and benchmarks are optional. The CI does not use their results:

```sh
$HOME/.config/zsh/scripts/check-deps.sh
zsh scripts/benchmark-startup.zsh [iterations]
python3 scripts/benchmark-workloads.py --workload parser --size 1000 --baseline-ref HEAD
```

- `scripts/benchmark-startup.zsh` measures the startup time for a command and for an interactive shell. It uses a temporary history file.
- `scripts/benchmark-workloads.py` measures the commands and the startup with generated test data, in isolated environments. It supports `--baseline-ref`, `--output` and `--self-test`.
- For a manual QA pass before a stable release, use the local checklist `qa-features.csv`. [`AGENTS.md`](https://github.com/Thundernirmal/zsh/blob/f67deb9f881f87a9e4ed7a60d504b775764cdf52/AGENTS.md) describes it.
