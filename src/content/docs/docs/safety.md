---
title: "Gotchas and Safety"
description: "Understand the boundaries before changing shell state."
---

## Gotchas and safety boundaries

1. **Fixed install path:** `init.zsh` loads `$HOME/.config/zsh/*.zsh`. Move the repository there or make a symlink there. Then run `zdoctor`.
2. **Sequence in `~/.zshrc`:** Source this configuration after Oh My Zsh or a different framework. Then its aliases have priority.
3. **Native file commands:** The configuration does not change `cat`, `mkdir`, `cp`, `mv` or `rm`. To see a file with syntax colors, use `bcat`.
4. **Dotfiles in globs:** A usual glob does not include dotfiles, because `GLOB_DOTS` is off. Use `*(D)` to include them. `ff` and `dusage` include hidden entries. But `ff` includes `.git` only with `--no-ignore`.
5. **A space does not hide a credential:** If a command starts with a space, Zsh does not save it in the history (`HIST_IGNORE_SPACE`). But other processes can see its arguments, and a record of the terminal can contain it.
6. **Global aliases are off by default:** They are defined only if you export `ZSH_GLOBAL_ALIASES=1` before startup. Then put quotes around text such as `'H'` or `'G'`.
7. **Empty `PATH` entries:** `path` shows empty entries, because Zsh reads them as the current directory.
8. **Completion uses `compinit`:** Without `compdef`, the completions of this configuration are not available and there is no message. `zdoctor` reports this condition.
9. **Minimum fzf version 0.68.0:** With an older version or a prerelease, all pickers are disabled. Plain `zhelp` continues to operate.
10. **Themes change only the session:** `ztheme use` changes only the current shell, and `ztheme export` does not edit `~/.zshrc`. The themes do not change prompts, tmux, editors, `bat`, Git or `LS_COLORS`.
11. **Pickers do not run commands:** Ctrl+R and `zhelp` put text on the command line, where you can edit it. Escape and Ctrl+C change nothing.
12. **`fkill` sends `SIGTERM` by default:** Use `fkill 9` only if the process does not stop after `SIGTERM`.
13. **`cgm` is optional and applies to one shell:**
    - If you install `secret-tool` during a session, restart the shell.
    - Run `cgm env`, `cgm unset` and `cgm delete` directly in the shell, not in a subshell or a pipe.
    - If you delete a credential, child processes that already run keep their copies.
14. **Package previews can use the network and caches:** `upkg` checks, searches, plans and `--dry-run` previews do not install or remove packages. But the package managers can connect to the network or write metadata.
15. **`--sudo` does not confirm a question:** You must answer the questions of the package manager and polkit.
16. **A list of updates is not the full upgrade:** The APT and Paru checks read cached metadata. The native upgrade command calculates the full change. `npkg outdated` compares outputs, not version numbers.
17. **A partial result is a failure:** If one `upkg` manager is partial, failed or blocked, the exit status is not zero. This is also true if one `npkg` row is `unknown`.
18. **Rich output is for people:** In a script, use a pipe, `NO_COLOR=1` or `--plain`.
19. **GNU/Linux only:** The configuration uses `ss`, GNU options, Linux `/proc` and sysfs paths. It does not support macOS or BSD.
20. **External network endpoints:** `weather` connects to `wttr.in`. `myip` connects to `ifconfig.me`. `headers` connects to the URL that you give.
21. **Scripts and automation:** Aliases and functions are for interactive use. In a script, call the programs directly, or source `init.zsh` in Zsh.
22. **Error output and names that start with `-`:** Errors go to standard error. The file, directory and search commands accept names that start with `-`. Use `--` to end the options.
