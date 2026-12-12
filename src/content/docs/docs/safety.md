---
title: "Gotchas and Safety"
description: "Understand the boundaries before changing shell state."
---

## Gotchas and safety boundaries

1. **Fixed install path:** `init.zsh` loads `$HOME/.config/zsh/*.zsh`. Move or symlink there, and verify with `zdoctor`.
2. **Source order matters:** Source this layer after Oh My Zsh or other frameworks when shared aliases should win.
3. **Native file semantics:** `cat`, `mkdir`, `cp`, `mv`, and `rm` are never redefined; use `bcat` for highlighted viewing.
4. **Dotfiles in globs:** Ordinary globs exclude dotfiles (`GLOB_DOTS` is off; use `*(D)` explicitly), whereas `ff` and `dusage` include hidden entries by design (`ff` still skips `.git` unless given `--no-ignore`).
5. **History spacing is not secret storage:** Leading-space history (`HIST_IGNORE_SPACE`) avoids saving a line locally but does not hide process arguments or terminal capture.
6. **Global aliases are opt-in:** Undefined unless `ZSH_GLOBAL_ALIASES=1` is exported before startup. Once enabled, quote literal tokens like `'H'` or `'G'`.
7. **Empty `PATH` entries:** `path` preserves empty components because Zsh resolves them as the current directory.
8. **Completion requires `compinit`:** Without `compdef`, custom completions stay silent; `zdoctor` flags this.
9. **fzf floor is 0.68.0+:** Older or prerelease builds disable all fuzzy pickers (plain `zhelp` still works).
10. **Session-only theme switching:** `ztheme use` affects only the current shell and `ztheme export` never edits `~/.zshrc`. Prompts, tmux, editors, `bat`, Git, and `LS_COLORS` are not themed here.
11. **Non-destructive pickers:** Ctrl+R and `zhelp` insert into the command buffer for editing; Escape/Ctrl+C never mutates state.
12. **`fkill` defaults to `SIGTERM`:** Use `fkill 9` only when graceful termination fails.
13. **CGM is startup-optional and shell-scoped:** Installing `secret-tool` mid-session requires restarting the shell. `cgm env`/`unset`/`delete` must run directly in the shell (not in a subshell or pipe), and deleting a secret cannot revoke copies already inherited by running children.
14. **Package previews can touch caches/network:** `upkg` inventories, searches, plans, and `--dry-run` previews never install or remove packages, but native queries may contact the network or write metadata.
15. **`--sudo` never auto-confirms:** Native package-manager and polkit prompts remain authoritative.
16. **Inventory vs transaction:** APT and Paru inventories read cached metadata; native upgrades resolve actual transactions. `npkg outdated` compares output identity, not version numbers.
17. **Partial package results return nonzero:** Any partial, failed, or blocked `upkg` backend—or any `unknown` `npkg` row—returns nonzero.
18. **Rich output is for humans:** Pipe output, set `NO_COLOR=1`, or use `--plain` for scripts.
19. **GNU/Linux only:** `ss`, GNU flags, Linux `/proc`, and sysfs paths are required; macOS and BSD are unsupported.
20. **External network endpoints:** `weather` contacts `wttr.in`, `myip` contacts `ifconfig.me`, and `headers` contacts the given URL.
21. **Non-interactive automation:** Aliases and functions are interactive features; scripts should call binaries directly or explicitly source `init.zsh` inside Zsh.
22. **Clean streams & leading dashes:** Errors stay on stderr; file, directory, and search helpers safely handle leading-dash inputs (use `--` to end options).
