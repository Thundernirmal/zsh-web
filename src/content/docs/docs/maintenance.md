---
title: "Maintenance and Verification"
description: "Explore the modules and verify changes to the config."
---

## Module layout

`init.zsh` sets shared shell options, then sources modules in numeric order:

| Module | Responsibility |
|---|---|
| `10-history.zsh` | Shared 100,000-entry history |
| `20-aliases.zsh` | Navigation, file, and Git aliases |
| `25-theme.zsh` | Semantic palette registry, color depth, glyphs, and fzf styling |
| `30-zoxide.zsh` | Guarded zoxide initialization and `zi` fzf gate |
| `40-fzf.zsh` | fzf validation, integration cache, previews, and bindings |
| `50-completion.zsh` | Lightweight global completion styles |
| `55-ui-helpers.zsh` | Rich terminal rendering and plain fallbacks |
| `60-functions.zsh` | Lazy registration for general helpers, `ztheme`, `upkg`, optional `npkg`, and `zdoctor` |
| `62-cgm.zsh` | Optional Secret Service credential manager |
| `65-help.zsh` | Lazy loader for `zhelp` |
| `66-compdefs.zsh` | Command-specific completions (no-op without `compdef`) |
| `70-globals.zsh` | Opt-in global pipe and redirection aliases |
| `80-tips.zsh` | Lazy loader for hook-free, on-demand `tips` |

Heavy implementations live in fixed repo-local lazy helpers under `lib/` and `functions/` and are parsed on first use:

- `functions/ztheme` and `functions/_fbr_format_entry` (autoloaded)
- `lib/functions-*.zsh` (domain loaders for files, system, Git, `upkg`, and `npkg`, plus shared fallbacks)
- `lib/theme-*.zsh`, `lib/ui-width-data.zsh`, `lib/command-registry.zsh`, `lib/help-catalogue.zsh`, and `lib/tips-catalogue.zsh`
- `lib/query-supervisor.zsh` (isolated process supervisor for captured package queries)

`lib/upkg-registry.zsh` is a small declarative manager list sourced at startup by `60-functions.zsh` and reused by `66-compdefs.zsh`.

## Maintenance and verification

### Documentation ownership

| Surface | Owns |
|---|---|
| `README.md` | Purpose, five-minute setup, requirements summary, and links |
| `GUIDE.md` | Complete user reference: behavior, examples, dependencies, safety boundaries, and gotchas |
| `lib/command-registry.zsh` | Shared terse command records (summary, usage, editable example, dependency label) |
| `lib/help-catalogue.zsh` | `zhelp` command, matching, interactive palette, and live availability checks |
| `lib/tips-catalogue.zsh` | Short, actionable reminders for user-facing actions only |

Completed specs, plans, and audits live in Git history; keep current behavior here and update every affected surface when user-facing behavior changes. See [`AGENTS.md`](https://github.com/Thundernirmal/zsh/blob/f78958ac752bc5d3d96fcc7702763ea05fb10559/AGENTS.md) for companion website (`zsh-web`) compatibility rules.

### Editing rules

- Startup-time tool checks use `(( $+commands[tool] ))`; checks inside function bodies use `command -v ... >/dev/null 2>&1` so `PATH` changes and test stubs work.
- Keep external integrations guarded with clean fallbacks, `50-completion.zsh` lightweight, and `80-tips.zsh` hook-free.
- Never add a plaintext `cgm` fallback, value-retrieving completion, or `eval`-based secret export.
- Treat changes in `20-aliases.zsh` as high impact; preserve native semantics for destructive file commands.
- Regenerate Unicode width intervals with `python3 scripts/generate-width-data.py` when updating Unicode data.

### Required checks

Run the full ordered test suite after edits:

```sh
zsh scripts/run-tests.zsh
```

`scripts/run-tests.zsh` runs syntax checks across all modules/helpers/scripts, all Zsh regression suites, PTY suites (for real `fzf`, UI rendering, previews, `upkg` timing/parallelism, and `cgm` interrupts when `python3` and `fzf` are available), and the fixed-install-path smoke test. CI (`.github/workflows/checks.yml`) runs both the core suite and a dedicated real-fzf matrix job against supported fzf releases. `skills-lock.json` tracks maintainer skill provenance only and is not a runtime dependency.

Optional host checks and benchmarks (never pass/fail CI gates):

```sh
$HOME/.config/zsh/scripts/check-deps.sh
zsh scripts/benchmark-startup.zsh [iterations]
python3 scripts/benchmark-workloads.py --workload parser --size 1000 --baseline-ref HEAD
```

- `scripts/benchmark-startup.zsh` measures warm command and interactive startup using a temporary history file.
- `scripts/benchmark-workloads.py` times synthetic helper and startup workloads in isolated environments (supports `--baseline-ref`, `--output`, and `--self-test`).
- For a stable-release manual QA pass, use the gitignored `qa-features.csv` checklist described in [`AGENTS.md`](https://github.com/Thundernirmal/zsh/blob/f78958ac752bc5d3d96fcc7702763ea05fb10559/AGENTS.md).
