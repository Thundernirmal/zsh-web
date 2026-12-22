---
title: "Shell Basics"
description: "History, completion, aliases, and everyday shortcuts."
---

## Shell options and history

### Options set by init.zsh

| Option | State | Behavior |
|---|---|---|
| `AUTO_PUSHD` | on | Every `cd` pushes the previous directory onto the stack |
| `PUSHD_IGNORE_DUPS` | on | Directory stack omits duplicates |
| `PUSHD_SILENT` | on | Stack changes do not print automatically |
| `GLOB_DOTS` | off | Ordinary globs exclude dotfiles |
| `NUMERIC_GLOB_SORT` | on | `file2` sorts before `file10` |
| `CORRECT` | off | Disables command spell-correction prompts |
| `NO_BEEP` | on | Suppresses the terminal bell |
| `INTERACTIVE_COMMENTS` | on | Allows `#` comments on interactive command lines |

Include dotfiles explicitly with `(D)`:

```zsh
print -rl -- *        # visible entries
print -rl -- *(D)     # visible and hidden entries
print -rl -- **/*(D)  # recursive, including hidden entries
```

Other useful Zsh globs:

```zsh
print -rl -- **/*.js
print -rl -- *(.m-1)      # files modified in the last day
print -rl -- *(Lk+100)    # files larger than 100 KiB
```

`EXTENDED_GLOB` is intentionally left off so `HEAD^`, `nixpkgs#bat`, and URLs with `#` pass through unquoted. Set `setopt EXTENDED_GLOB` in `~/.zshrc` if you want `^`, `~`, and `#` glob operators; `init.zsh` will not unset it.

### Directory stack

```zsh
cd /etc
cd /var/log
dirs -v
cd ~1
popd
```

With `AUTO_PUSHD`, ordinary `cd`, `mkcd`, `croot`, `zwork go`, `zwork --pick` and `fbr` worktree jumps keep a directory stack without duplicate paths. Use `dirs -v` to find the index, then `cd ~2` to revisit entry 2.

### History

| Setting | Value or state |
|---|---|
| `HISTFILE` | `~/.zsh_history`, or `ZSH_HISTFILE` when set |
| `HISTSIZE` / `SAVEHIST` | `100000` |
| `APPEND_HISTORY` | on |
| `SHARE_HISTORY` | on |
| `HIST_IGNORE_ALL_DUPS` | on |
| `HIST_FIND_NO_DUPS` | on |
| `HIST_IGNORE_SPACE` | on |
| `HIST_REDUCE_BLANKS` | on |

`10-history.zsh` overrides any earlier `HISTFILE` (such as Oh My Zsh's). To relocate history, export `ZSH_HISTFILE` before sourcing `init.zsh` and ensure its parent directory exists:

```zsh
export ZSH_HISTFILE="${XDG_STATE_HOME:-$HOME/.local/state}/zsh/history"
```

History is shared across shells. Commands prefixed with a space are not saved, duplicate search results are skipped, and extra blanks are collapsed.

## Completion

Global completion styles (`50-completion.zsh`) stay intentionally minimal for speed:

- Case-insensitive command and filename matching
- Repeated slash cleanup (`squeeze-slashes`)
- Process details for `kill <Tab>`

Heavy menu selection, grouped listings, and global colored completion lists are omitted to keep Tab fast.

Command-specific completions (`66-compdefs.zsh`) cover all 26 public commands:

```zsh
upkg      npkg       cgm        ztheme     zhelp      zdoctor
tips      extract    peek       mkcd       ff         ft
headers   dusage     bigfiles   fkill      fbr        croot
path      ports      myip       weather    gitcount   fanprofile
zwork     zmachine
```

- `zwork` completes names with paths from both files after `go`, `path`, `run`, or `--pick` and offers commands after `run NAME`. `zmachine compare` completes filenames.
- `npkg` and `cgm` completions register only when their commands are defined.
- No-argument helpers (`croot`, `path`, `myip`, `weather`, `gitcount`, `fanprofile`) show a `no arguments` hint on Tab; type `-` first to complete `-h`/`--help`.
- `upkg --only` and `--skip` offer only managers detected on this machine (marking active managers vs alternates `available via --only`).
- `npkg` completion reads any existing offline attribute cache, and `cgm` completion reads the name-only catalogue. Pressing Tab never invokes a package manager or Nix, refreshes caches, contacts Secret Service, or retrieves secrets.
- If `compinit` has not run before `init.zsh`, `66-compdefs.zsh` is a quiet no-op.

## Aliases

### Navigation

| Alias | Expansion |
|---|---|
| `..` | `cd ..` |
| `...` | `cd ../..` |
| `....` | `cd ../../..` |
| `-` | `cd -` |

### File operations and viewing

| Alias | Behavior |
|---|---|
| `ls` | `lsd`, or `command ls --color=auto` |
| `ll` | Long listing including hidden entries and human-readable sizes |
| `la` | Listing including hidden entries |
| `lt` | Three-level tree; defined only with `lsd` or `tree` |
| `bcat` | `bat`/`batcat --style=numbers --paging=never`; defined only when `bat` or `batcat` is installed. GNU-only `cat` flags (`-v`, `-e`, `-E`, `-T`, `-b`, `-t`, `-s`, `--show-ends`, etc.) delegate to real `cat` |
| `grep` | Adds `--color=auto` |
| `diff` | Adds `--color=auto` |

Native `cat`, `mkdir`, `cp`, `mv`, and `rm` are never redefined.

### Git extras

| Alias | Expansion |
|---|---|
| `glog` | `git log --oneline --graph --decorate -20` |
| `gpr` | `git pull --rebase` |
| `gun` | `git reset HEAD~1 --soft` |
| `gcount` | `gitcount` (overrides Oh My Zsh's conflicting alias when sourced afterward) |

### Weather

`weather` is a lazy shell function rather than an alias—see [General helpers](/docs/commands/#general-helpers):

```zsh
weather
```

It fetches the default concise forecast from `https://wttr.in` over HTTPS (HTTP/1.1) and takes no location argument (`weather --help` prints usage without making a request).

### Global aliases

Global aliases are **disabled by default** because unquoted tokens like `H` or `G` expand anywhere on a command line (turning `echo H` into `echo | head`). Enable them explicitly before sourcing `init.zsh`:

```zsh
export ZSH_GLOBAL_ALIASES=1  # in ~/.zshrc, before sourcing init.zsh
```

Quote a token to keep it literal (`echo 'H'`). When disabled, `zhelp` marks them unavailable.

| Alias | Expansion | Example |
|---|---|---|
| `G` | `\| grep` | `git log G fix` |
| `L` | `\| less` | `git diff L` |
| `W` | `\| wc -l` | `ps aux W` |
| `H` | `\| head` | `dmesg H` |
| `T` | `\| tail` | `cat app.log T` |
| `NE` | `2>/dev/null` | `optional-command NE` |
| `NUL` | `>/dev/null 2>&1` | `noisy-command NUL` |
