---
title: "Shell Basics"
description: "History, completion, aliases, and everyday shortcuts."
---

## Shell options and history

### Options set by init.zsh

| Option | State | Behavior |
|---|---|---|
| `AUTO_PUSHD` | on | Each `cd` puts the previous directory on the directory stack |
| `PUSHD_IGNORE_DUPS` | on | The directory stack contains each directory only one time |
| `PUSHD_SILENT` | on | Zsh does not print the stack when it changes |
| `GLOB_DOTS` | off | A usual glob does not include dotfiles |
| `NUMERIC_GLOB_SORT` | on | `file2` comes before `file10` |
| `CORRECT` | off | Zsh does not ask you to correct the spelling of a command |
| `NO_BEEP` | on | The terminal bell is off |
| `INTERACTIVE_COMMENTS` | on | You can write `#` comments on the command line |

To include dotfiles in a glob, add `(D)`:

```zsh
print -rl -- *        # visible entries
print -rl -- *(D)     # visible and hidden entries
print -rl -- **/*(D)  # all levels, with hidden entries
```

These Zsh globs are also useful:

```zsh
print -rl -- **/*.js
print -rl -- *(.m-1)      # files that changed in the last day
print -rl -- *(Lk+100)    # files larger than 100 KiB
```

`EXTENDED_GLOB` is off. This is intentional, because you can then type `HEAD^`, `nixpkgs#bat` and URLs with `#` without quotes. If you want the glob operators `^`, `~` and `#`, set `setopt EXTENDED_GLOB` in `~/.zshrc`. `init.zsh` does not turn it off.

### Directory stack

```zsh
cd /etc
cd /var/log
dirs -v
cd ~1
popd
```

With `AUTO_PUSHD`, these commands keep a directory stack without duplicate paths: `cd`, `mkcd`, `croot`, `zwork go`, `zwork --pick` and a change of worktree in `fbr`. Use `dirs -v` to find the number of an entry. Then use, for example, `cd ~2` to go to entry 2.

### History

| Setting | Value or state |
|---|---|
| `HISTFILE` | `~/.zsh_history`, or `ZSH_HISTFILE` if it is set |
| `HISTSIZE` / `SAVEHIST` | `100000` |
| `APPEND_HISTORY` | on |
| `SHARE_HISTORY` | on |
| `HIST_IGNORE_ALL_DUPS` | on |
| `HIST_FIND_NO_DUPS` | on |
| `HIST_IGNORE_SPACE` | on |
| `HIST_REDUCE_BLANKS` | on |

`10-history.zsh` replaces an earlier `HISTFILE`, for example the value from Oh My Zsh. To move the history, export `ZSH_HISTFILE` before the line that sources `init.zsh`. Make sure that its parent directory exists:

```zsh
export ZSH_HISTFILE="${XDG_STATE_HOME:-$HOME/.local/state}/zsh/history"
```

All open shells share the history. Zsh does not save a command that starts with a space. A search does not show the same command two times, and Zsh removes unnecessary spaces.

## Completion

`50-completion.zsh` sets only a small number of global styles, because completion must be fast:

- Commands and file names match without regard to letter case.
- `squeeze-slashes` reads two or more slashes as one slash.
- `kill <Tab>` shows details of the processes.

There is no menu selection, group list or global color in the completion lists. These functions make Tab slower.

`66-compdefs.zsh` adds completions for all 26 public commands:

```zsh
upkg      npkg       cgm        ztheme     zhelp      zdoctor
tips      extract    peek       mkcd       ff         ft
headers   dusage     bigfiles   fkill      fbr        croot
path      ports      myip       weather    gitcount   fanprofile
zwork     zmachine
```

- `zwork` completes the workspace names after `go`, `path`, `run` or `--pick`. It shows the paths from the two workspace files. After `run NAME`, it completes commands. `zmachine compare` completes file names.
- The completions for `npkg` and `cgm` are available only when these commands are defined.
- `croot`, `path`, `myip`, `weather`, `gitcount` and `fanprofile` have no arguments. For these commands, Tab shows the text `no arguments`. To complete `-h` or `--help`, type `-` first.
- `upkg --only` and `--skip` show only the package managers on this machine. An active manager has the label `active`. An alternate manager has the label `available via --only`.
- `npkg` completion reads the attribute cache if it exists. `cgm` completion reads only the names of the credentials.
- Tab does not start a package manager or Nix. It does not update a cache, connect to Secret Service or read a credential value.
- If `compinit` did not run before `init.zsh`, `66-compdefs.zsh` does nothing and shows no message.

## Aliases

### Navigation

| Alias | Command |
|---|---|
| `..` | `cd ..` |
| `...` | `cd ../..` |
| `....` | `cd ../../..` |
| `-` | `cd -` |

### File operations and viewing

| Alias | Behavior |
|---|---|
| `ls` | `lsd`, or `command ls --color=auto` |
| `ll` | Long list with hidden entries and sizes that are easy to read |
| `la` | List with hidden entries |
| `lt` | Directory tree with a maximum of three levels. It is defined only with `lsd` or `tree`. |
| `bcat` | `bat` or `batcat` with `--style=numbers --paging=never`. It is defined only when one of these tools is installed. For the options that only GNU `cat` has (`-v`, `-e`, `-E`, `-T`, `-b`, `-t`, `-s`, `--show-ends` and similar options), it runs the usual `cat`. |
| `grep` | Adds `--color=auto` |
| `diff` | Adds `--color=auto` |

The configuration does not change `cat`, `mkdir`, `cp`, `mv` or `rm`.

### Git extras

| Alias | Command |
|---|---|
| `glog` | `git log --oneline --graph --decorate -20` |
| `gpr` | `git pull --rebase` |
| `gun` | `git reset HEAD~1 --soft` |
| `gcount` | `gitcount`. It replaces a different alias from Oh My Zsh if you source this configuration later. |

### Weather

`weather` is a lazy shell function, not an alias. Refer to [General helpers](/docs/commands/#general-helpers).

```zsh
weather
```

It gets the short default forecast from `https://wttr.in` through HTTPS (HTTP/1.1). You cannot give a location. `weather --help` prints the usage text and does not send a request.

### Global aliases

Global aliases are **disabled by default**. Zsh replaces a global alias at each position on the command line, if it has no quotes. For example, `echo H` becomes `echo | head`. To enable the global aliases, add this line before the line that sources `init.zsh`:

```zsh
export ZSH_GLOBAL_ALIASES=1  # in ~/.zshrc, before init.zsh
```

To type the name as text, use quotes, for example `echo 'H'`. When the global aliases are disabled, `zhelp` shows them as not available.

| Alias | Replacement | Example |
|---|---|---|
| `G` | `\| grep` | `git log G fix` |
| `L` | `\| less` | `git diff L` |
| `W` | `\| wc -l` | `ps aux W` |
| `H` | `\| head` | `dmesg H` |
| `T` | `\| tail` | `cat app.log T` |
| `NE` | `2>/dev/null` | `optional-command NE` |
| `NUL` | `>/dev/null 2>&1` | `noisy-command NUL` |
