---
title: "Installation and Requirements"
description: "Set up your shell and check the tools it needs."
---

## Setup and scope

The repository is expected at `~/.config/zsh` because `init.zsh` loads modules from that fixed location:

```sh
git clone https://github.com/Thundernirmal/zsh.git "$HOME/.config/zsh"
```

Source it near the end of `~/.zshrc`:

```zsh
if [ -r "$HOME/.config/zsh/init.zsh" ]; then
  source "$HOME/.config/zsh/init.zsh"
fi
```

Source it after Oh My Zsh so these aliases and functions take precedence. Without a framework, run `compinit` first so Tab completion registers:

```zsh
autoload -Uz compinit && compinit -i
```

Reload and verify:

```zsh
exec zsh
$HOME/.config/zsh/scripts/check-deps.sh
zdoctor
```

**Managed here:** Zsh options and history defaults, aliases and functions, guarded zoxide/fzf/Nix/Secret Service integrations, lightweight completion tuning and command completions, terminal UI helpers, `zhelp`, and `tips`.

**Left in `~/.zshrc`:** frameworks/plugins, prompts, `PATH`, `compinit`, and non-Zsh shells.

Unreadable modules are skipped quietly, and `62-cgm.zsh` is skipped whenever `secret-tool` is absent at startup. Run `zdoctor` if a feature is silently missing.

## Dependencies

Check tool availability at any time:

```sh
$HOME/.config/zsh/scripts/check-deps.sh
```

### Required for the intended setup

| Command | Used for |
|---|---|
| `zsh` | Shell and module syntax |
| `git` | Git helpers and `fbr` |
| `curl` | `weather`, `headers`, and `myip` |
| `ss` | `ports` |
| `lsd` | Preferred file listing |
| `zoxide` | `z` and `zi` navigation |
| `fzf` 0.68.0+ | Keybindings and every fuzzy picker |

`fzf` must report a stable numeric version of at least `0.68.0`. Missing, prerelease, malformed, or older builds fail the check and disable fuzzy workflows (there is no reduced UI for older versions). If your distro ships an older build, upgrade from a newer package source or follow the [official fzf installation instructions](https://github.com/junegunn/fzf#installation), then restart the shell.

### Optional integrations and fallbacks

| Command | Effect when present | Fallback or absence behavior |
|---|---|---|
| `bat` / `batcat` | Highlighted `bcat`, `peek`, and file previews | `bcat` is undefined; `peek` and previews use `sed` |
| `tree` | `lt` and directory previews without `lsd` | Previews use `ls`; `lt` is undefined without `lsd` or `tree` |
| `fd` / `fdfind` | Faster `ff` search | GNU `find` |
| `rg` | Faster `ft` content search | Recursive `grep` |
| `checkupdates` (`pacman-contrib`) + `fakeroot` | Fresh Pacman inventories via a private database | Falls back to labelled cached `pacman -Qu`; if `checkupdates` is installed but fails, the check fails rather than switching to cached data |
| `setsid` (`util-linux`) | Isolated captured package queries | Captured queries report a missing prerequisite |
| `jq` | `npkg refresh`, `npkg outdated`, compact `npkg list`, and Nix pickers | Those workflows are unavailable; basic Nix commands still work |
| `secret-tool` | Enables `cgm` at startup | `62-cgm.zsh` is skipped |
| `gdbus` | `cgm check` and `zdoctor --secrets` health probe | Health probe explains missing tool; storage and loading still work |
| `nix` | Enables `npkg` and the `upkg` Nix backend | Nix commands stay undefined |
| `nix-collect-garbage` | `upkg clean --only nix` | Nix cleanup reports a failure |
| `unzip`, `unrar`, `7z`/`7zz`/`7za`, `unxz`, `unzstd`, etc. | Format-specific archive extraction | `extract` reports the missing tool on use |

On Arch, install fresh Pacman inventory support with `sudo pacman -S pacman-contrib fakeroot`. On Debian and Ubuntu, `batcat` and `fdfind` are detected automatically—no wrappers are needed. Package managers (`apt`, `dnf`, `pacman`, `paru`, `brew`, `flatpak`, `nix`, `npm`) are detected at runtime rather than treated as setup dependencies.
