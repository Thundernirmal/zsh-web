---
title: "Installation and requirements"
description: "Install the configuration and the tools that it uses."
---

## Setup and scope

Read [Before you start](/docs/installation/#before-you-start) first. Then do these steps:

1. Clone a release into `~/.config/zsh`. `init.zsh` loads its modules from that fixed location.

   ```sh
   git clone --branch v2026.12.23 https://github.com/Thundernirmal/zsh.git "$HOME/.config/zsh"
   ```

   This command installs release `v2026.12.23`. For the newest tag, refer to the [latest release](https://github.com/Thundernirmal/zsh/releases/latest) and use its tag in the command.

2. Add this block near the end of `~/.zshrc`:

   ```zsh
   # Only without Oh My Zsh or a different framework that runs compinit.
   autoload -Uz compinit && compinit -i

   if [ -r "$HOME/.config/zsh/init.zsh" ]; then
     source "$HOME/.config/zsh/init.zsh"
   fi
   ```

   - With Oh My Zsh, put the block after the line that sources `oh-my-zsh.sh`. Then the aliases and functions of this configuration have priority. Remove the `compinit` line, because Oh My Zsh runs `compinit`.
   - Without a framework, keep the `compinit` line. It must run before `init.zsh`, or Tab completion does not know the commands.

3. Start the shell again and examine the setup:

   ```zsh
   exec zsh
   $HOME/.config/zsh/scripts/check-deps.sh
   zdoctor
   ```

**This repository controls these items:**

- Zsh options and history defaults
- Aliases and functions
- The integrations with zoxide, fzf, Nix and Secret Service, each with a guard
- Small completion settings and the completions of the commands
- The code that draws terminal output, `zhelp` and `tips`

**These items stay in `~/.zshrc`:** frameworks, plugins, prompts, `PATH` and `compinit`. The configuration does not support shells other than Zsh.

`init.zsh` skips a module that it cannot read, and it does not show a message. It also skips `62-cgm.zsh` if `secret-tool` is not installed at startup. If a function is missing, run `zdoctor`.

### Before you start

- The configuration operates only on GNU/Linux. It does not support macOS or BSD.
- The minimum fzf version is 0.68.0. Some distributions supply an older version. In that case, install a version from the [fzf releases](https://github.com/junegunn/fzf/releases).
- Install the other [required tools](/docs/installation/#required-for-the-intended-setup).

The configuration changes these items in your shell:

| Item | Change |
|---|---|
| Aliases | It replaces `ls`, `ll`, `la`, `lt`, `grep` and `diff`. It also adds the other names in [Aliases](/docs/shell-basics/#aliases). |
| History | It uses `~/.zsh_history` and shares the history between all open shells. To use a different file, set `ZSH_HISTFILE`. Refer to [History](/docs/shell-basics/#history). |
| Keys | fzf uses Ctrl+T, Ctrl+R and Alt+C. Refer to [Keybindings](/docs/finders/#keybindings). |
| Shell options | It sets the options in [Options set by init.zsh](/docs/shell-basics/#options-set-by-initzsh). |

If `~/.config/zsh` contains your own files, move them to a different location before you clone.

### Update

The correct steps are different for a release tag and for the `master` branch. To see which one you have, run this command:

```sh
git -C "$HOME/.config/zsh" status
```

**For a release tag**, the first line is `HEAD detached at v...` or `Not currently on any branch.` A clone of a tag has no active branch. Thus `git pull` does not operate. Select the new tag:

```sh
git -C "$HOME/.config/zsh" fetch --tags
git -C "$HOME/.config/zsh" tag --list 'v*' --sort=-v:refname | head -n 1
```

The last command prints the newest tag. Use that tag in this command:

```sh
git -C "$HOME/.config/zsh" checkout v2026.12.23
```

**For the `master` branch**, the first line is `On branch master`. Pull the new commits:

```sh
git -C "$HOME/.config/zsh" pull --ff-only
```

Then start the shell again and examine the setup:

```zsh
exec zsh
zdoctor
```

An update does not change `workspaces.local.conf`, the history or the credentials. If you changed other files in the directory, Git can stop the update. Then commit or stash your changes and try again.

### Remove

1. Copy `~/.config/zsh/workspaces.local.conf` to a different location if you want to keep your workspace names.
2. If you used `cgm`, delete the credentials that you do not want to keep. You cannot do this with `cgm` after you remove the configuration.

   ```zsh
   cgm list
   cgm delete <name ...>
   ```

3. Remove the source block from `~/.zshrc`. Also remove the `ZSH_*` settings of this configuration. If you added the `compinit` line only for this configuration, you can also remove it.
4. Start the shell again:

   ```zsh
   exec zsh
   ```

5. Delete the directory. This also deletes `workspaces.local.conf` and all other local changes in it.

   ```sh
   rm -rf "$HOME/.config/zsh"
   ```

6. Close the open terminals. They can contain functions and fzf settings of the configuration until you open them again.

These items stay on your machine after you delete the directory:

| Item | Location | What you can do |
|---|---|---|
| fzf cache | `${XDG_CACHE_HOME:-~/.cache}/zsh/fzf/` | Delete the `fzf` directory. Keep the other files in `zsh/`, because different software can use them. |
| zoxide cache | `${XDG_CACHE_HOME:-~/.cache}/zsh/zoxide/` | Delete the `zoxide` directory only. |
| `npkg` cache | `${XDG_CACHE_HOME:-~/.cache}/npkg/` | Delete the directory. |
| Names of the `cgm` credentials | `${XDG_DATA_HOME:-~/.local/share}/cgm/` | Delete the directory after you delete the credentials. |
| Values of the `cgm` credentials | Secret Service | Use `cgm delete <name ...>` before you remove the configuration. |
| History | `~/.zsh_history`, or the `ZSH_HISTFILE` location | Keep the file. It contains your command history, and Zsh continues to use it. |

## Dependencies

You can find the missing tools at any time:

```sh
$HOME/.config/zsh/scripts/check-deps.sh
```

### Required for the intended setup

| Tool | Use |
|---|---|
| `zsh` | Shell and module syntax |
| `git` | Git commands and `fbr` |
| `curl` | `weather`, `headers` and `myip` |
| `ss` | `ports` |
| `lsd` | Preferred file lists |
| `zoxide` | Navigation with `z` and `zi` |
| `fzf` 0.68.0+ | Key bindings and all pickers |

`fzf` must report a stable numeric version of `0.68.0` or newer. If the version is missing, older, a prerelease or not valid, the check fails and all pickers are disabled. There is no smaller picker for older versions.

If your distribution supplies an older version, use a newer package source or the [official fzf installation instructions](https://github.com/junegunn/fzf#installation). Then restart the shell.

### Optional integrations and fallbacks

| Tool | Effect when it is installed | Behavior when it is not installed |
|---|---|---|
| `bat` / `batcat` | Syntax colors in `bcat`, `peek` and file previews | `bcat` is not defined. `peek` and the previews use `sed`. |
| `tree` | `lt` and directory previews without `lsd` | The previews use `ls`. `lt` is not defined without `lsd` or `tree`. |
| `fd` / `fdfind` | Faster `ff` search | `ff` uses GNU `find`. |
| `rg` | Faster `ft` search | `ft` uses recursive `grep`. |
| `checkupdates` (`pacman-contrib`) and `fakeroot` | Current Pacman updates from a private database | `upkg` uses cached `pacman -Qu` and shows the label "cached". If `checkupdates` is installed but fails, the check fails. It does not change to cached data. |
| `setsid` (`util-linux`) | Isolated captured package queries | These queries report that the tool is missing. |
| `jq` | `npkg refresh`, `npkg outdated`, the compact `npkg list` and the Nix pickers | These functions are not available. The basic Nix commands continue to operate. |
| `secret-tool` | `cgm` at startup | `init.zsh` skips `62-cgm.zsh`. |
| `gdbus` | The Secret Service check in `cgm check` and `zdoctor --secrets` | The check tells you that the tool is missing. You can store and load credentials without it. |
| `nix` | `npkg` and the Nix part of `upkg` | The Nix commands are not defined. |
| `nix-collect-garbage` | `upkg clean --only nix` | The Nix cleanup reports a failure. |
| `unzip`, `unrar`, `7z`/`7zz`/`7za`, `unxz`, `unzstd` and similar tools | `extract` for the related archive type | `extract` tells you which tool is missing. |

On Arch, use `sudo pacman -S pacman-contrib fakeroot` to get current Pacman updates in `upkg`. On Debian and Ubuntu, the configuration finds `batcat` and `fdfind` automatically. You do not have to make a link or a wrapper.

The package managers are not setup dependencies. `upkg` finds `apt`, `dnf`, `pacman`, `paru`, `brew`, `flatpak`, `nix` and `npm` when it runs.
