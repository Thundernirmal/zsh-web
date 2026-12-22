---
title: "Navigation and Finders"
description: "Move between directories and make the most of fzf."
---

## Zoxide and fzf

### Zoxide

When `zoxide` is installed, `30-zoxide.zsh` initializes `z` and `zi`:

```zsh
z projects
z myapp src
zoxide query -l        # list remembered directories
zi projects
```

- `z` jumps to ranked directories; `zi` opens zoxide's interactive picker behind the shared fzf version gate and shared directory theme (`_ZO_FZF_OPTS`).
- With zoxide completion active, `z pro` followed by Tab completes local directory names. Type `z projects`, a space, then Tab for the interactive picker. It uses the same fzf version check and layout refresh as `zi`.
- Managed `_ZO_FZF_OPTS` preserves zoxide's picker defaults (`--exact`, `--no-sort`, `--keep-right`, `--exit-0`, Tab/Shift-Tab navigation, and a width-fitted directory preview toggled with Ctrl+P) followed by inherited `FZF_DEFAULT_OPTS`, `ZSH_FZF_EXTRA_OPTS`, and inherited `_ZO_FZF_OPTS`.
- Generated integration is syntax-checked (`zsh -fn`) and cached in `${XDG_CACHE_HOME:-$HOME/.cache}/zsh/zoxide/` (keyed by binary metadata, `_ZO_ECHO`, `_ZO_RESOLVE_SYMLINKS`, and Zsh version), with cache files older than 30 days pruned on publish. Startup is safe under `NO_UNSET` and rolls back hooks cleanly on failure.

### fzf requirement and startup

Every fuzzy workflow requires stable `fzf` 0.68.0 or newer. On the first interactive prompt for a new `fzf` binary, `40-fzf.zsh`:

1. Validates the version
2. Captures `fzf --zsh` output
3. Syntax-checks the generated Zsh (`zsh -fn`)
4. Writes an owner-only cache under `${XDG_CACHE_HOME:-$HOME/.cache}/zsh/fzf/` (pruning files older than 30 days)
5. Activates widgets, completions, and shared presentation options

- **Safe rollback & silent non-interactive mode:** Failed activation restores prior functions, widgets, keymaps, and options without partial state. Non-interactive shells and `zsh -i -c` skip ZLE initialization silently.
- **Aliases and nested shells:** Binary lookup ignores aliases/functions (so `alias fzf=...` will not break pickers; put shared flags in `ZSH_FZF_EXTRA_OPTS`). Nested shells (`exec zsh`, tmux panes, subshells) recover only the user's option layer so managed flags do not pile up.
- **Rebuilding the cache:** Delete `${XDG_CACHE_HOME:-$HOME/.cache}/zsh/fzf/` and restart the shell. Presentation changes (`ztheme`, layout, glyphs, `NO_COLOR`) refresh without regenerating `fzf --zsh`.

### Keybindings

| Binding | Action |
|---|---|
| Ctrl+T | Pick a file or directory and insert its path at the cursor |
| Ctrl+R | Pick a history entry and insert it into the buffer for editing |
| Alt+C | Pick a directory and `cd` into it |

- **Previews:** Ctrl+T previews directories with `lsd`, `tree`, or `ls`, and files with `bat`/`batcat` or the first 200 lines via `sed`. Ctrl+R previews the full command. Every preview picker binds Ctrl+P to toggle previews and Ctrl+/ to toggle word wrapping (keeping `?` free for searching).
- **`**<Tab>` completions:** `FZF_COMPLETION_OPTS`, `FZF_COMPLETION_PATH_OPTS`, and `FZF_COMPLETION_DIR_OPTS` apply matching labels and themes without changing completion semantics.
- **Shared picker behavior:** `fkill`, `fbr`, `zi`, `zhelp`, `ff --pick`, `ft --pick`, and interactive `npkg` pickers share the same frame, 100-column preview split, and terminal-fitted footers (narrow windows drop secondary hints before `Esc close`; reopen after a resize to refit). Escape and Ctrl+C are always non-destructive. The shell's own command pickers ignore inherited `--print-query`, `--expect`, `--read0` and `--print0` to keep selections separate from other output. An empty selection or cancellation returns success. Other fzf failures propagate to the caller.
