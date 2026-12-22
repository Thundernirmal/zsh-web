---
title: "Navigation and Finders"
description: "Move between directories and make the most of fzf."
---

## Zoxide and fzf

### Zoxide

If `zoxide` is installed, `30-zoxide.zsh` defines `z` and `zi`:

```zsh
z projects
z myapp src
zoxide query -l        # list the directories that zoxide knows
zi projects
```

- `z` goes to the best match from the directories that you visited before. `zi` opens the zoxide picker. It has the same fzf version check and directory theme (`_ZO_FZF_OPTS`) as the other pickers.
- When zoxide completion is active, `z pro` and Tab complete the names of local directories. To open the picker, type `z projects`, a space, and then Tab. It uses the same fzf version check and layout as `zi`.
- The managed `_ZO_FZF_OPTS` keeps the picker defaults of zoxide:
  - `--exact`, `--no-sort`, `--keep-right` and `--exit-0`
  - Navigation with Tab and Shift+Tab
  - A directory preview that agrees with the terminal width. Ctrl+P hides or shows it.
- After these defaults come the inherited `FZF_DEFAULT_OPTS`, `ZSH_FZF_EXTRA_OPTS` and the inherited `_ZO_FZF_OPTS`.
- The configuration examines the syntax of the generated integration with `zsh -fn`. Then it writes the integration to `${XDG_CACHE_HOME:-$HOME/.cache}/zsh/zoxide/`.
- The name of the cache file depends on the metadata of the program, `_ZO_ECHO`, `_ZO_RESOLVE_SYMLINKS` and the Zsh version. When it writes a new file, the configuration deletes cache files that are older than 30 days.
- Startup is safe with `NO_UNSET`. If startup fails, the configuration removes its hooks.

### fzf requirement and startup

All pickers must have a stable `fzf` version of 0.68.0 or newer. At the first interactive prompt with a new `fzf` program, `40-fzf.zsh` does these steps:

1. It validates the version.
2. It records the output of `fzf --zsh`.
3. It examines the syntax of this Zsh code with `zsh -fn`.
4. It writes a cache that only the owner can read, in `${XDG_CACHE_HOME:-$HOME/.cache}/zsh/fzf/`. It also deletes files that are older than 30 days.
5. It starts the widgets, the completions and the shared picker options.

- **Failure:** If a step fails, the configuration restores the previous functions, widgets, keymaps and options. There is no partial state.
- **Non-interactive shells:** Non-interactive shells and `zsh -i -c` skip the ZLE setup and show no message.
- **Aliases:** The search for the `fzf` program ignores aliases and functions. Thus `alias fzf=...` does not cause a failure in the pickers. Put your shared options in `ZSH_FZF_EXTRA_OPTS`.
- **Nested shells:** `exec zsh`, tmux panes and subshells get only your own options. Thus the managed options do not occur many times.
- **New cache:** To make the cache again, delete `${XDG_CACHE_HOME:-$HOME/.cache}/zsh/fzf/` and restart the shell. A change of the theme, layout, glyphs or `NO_COLOR` does not run `fzf --zsh` again.

### Keybindings

| Keys | Action |
|---|---|
| Ctrl+T | Select a file or directory and insert its path at the cursor |
| Ctrl+R | Select a history entry and insert it on the command line, where you can edit it |
| Alt+C | Select a directory and go to it |

**Previews**

- Ctrl+T shows a directory with `lsd`, `tree` or `ls`. It shows a file with `bat` or `batcat`, or the first 200 lines with `sed`.
- Ctrl+R shows the full command.
- In each picker with a preview, Ctrl+P hides or shows the preview. Ctrl+/ changes the line wrap. You can thus use `?` in a search.

**Completion with `**<Tab>`**

`FZF_COMPLETION_OPTS`, `FZF_COMPLETION_PATH_OPTS` and `FZF_COMPLETION_DIR_OPTS` add the correct labels and themes. They do not change the results of the completion.

**Behavior of all pickers**

- `fkill`, `fbr`, `zi`, `zhelp`, `ff --pick`, `ft --pick` and the `npkg` pickers have the same frame. If the terminal has 100 columns or more, the preview is on the right.
- The footer agrees with the terminal width. In a narrow window, it does not show the less important keys before `Esc close`. After you change the window size, open the picker again to update the footer.
- Escape and Ctrl+C close a picker and change nothing.
- If you select nothing or cancel, the exit status is 0. For other fzf failures, the command returns the fzf status.
- The pickers of the commands ignore the inherited options `--print-query`, `--expect`, `--read0` and `--print0`. Then other output does not mix with the selection.
