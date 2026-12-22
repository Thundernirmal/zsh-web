---
title: "Command Discovery and Helpers"
description: "Find commands and learn the helpers behind them."
---

## Command discovery

### zhelp

`zhelp` searches the public functions, the aliases and the subcommands that have their own entry:

```zsh
zhelp                  # open the picker, or print a plain table
zhelp package          # search the catalogue
zhelp upkg             # show the entry of one command
zhelp --all npkg       # include commands that are not available
zhelp --plain file     # print plain output
zhelp -- --network     # find an option in the usage text
zhelp --help
```

**Available commands**

- By default, `zhelp` does not show commands that are not available on this machine. A plain list tells you how many commands it does not show, and it refers to `zhelp --all`.
- If a query finds only commands that are not available, `zhelp` shows their names and returns 1. It also tells you to use `zhelp --all <query>`.
- A disabled global alias shows the text `disabled; export ZSH_GLOBAL_ALIASES=1 before startup`.

**Search**

- A query finds text at all positions in a command name. For example, `kill` finds `fkill`.
- In the category, the summary and the usage text, a query finds text only at the start of a word. `zhelp` does not search the examples.
- The sequence of the results is: the exact name, names that start with the query, names that contain the query, then all other results.
- `zhelp` reads two or more words as one phrase. For example, `zhelp cgm env` finds `cgm-env`.
- If there is no result, `zhelp` shows a maximum of five names after `Close matches:`.

**Subcommand entries**

`upkg-plan`, `npkg-remove`, `cgm-env`, `cgm-status` and `cgm-check` are entries for frequent subcommands. They are available only when their parent command is available. `cgm-check` is available only if `gdbus` is also installed.

**Picker**

- The picker shows the command, the category and the summary in columns.
- Enter puts the example on the command line, where you can edit it. `zhelp` does not run it.
- If you give a query, the picker starts with it. Clear the search text to see all available commands.
- If only the usage text contains the query, the row shows the usage text and not the summary.
- Ctrl+P shows or hides the usage preview. Ctrl+/ changes the line wrap. Escape closes the picker and does not change the command line.
- Without fzf or a terminal, `zhelp` prints plain output.

### tips

`tips` prints short tips for the tools on your machine. It loads on first use and does not add a hook:

```text
tip: Run mkcd <dir> to make a directory and go into it
```

| Command | Result |
|---|---|
| `tips` | One random tip. It does not show the same tip two times in sequence. |
| `tips --all` | All tips for this machine, one on each line |
| `tips <query>` | The tips that contain the phrase. The search ignores letter case. |
| `tips --help` | The usage text |

If no tip contains the query, `tips` prints `tips: no tips matched: <query>` to standard error and returns 1.

### zdoctor

`zdoctor` finds problems in the setup and the integrations. It does not change anything:

```zsh
zdoctor              # local checks only
zdoctor --network    # also connect to the myip and weather endpoints
zdoctor --secrets    # also ping Secret Service through gdbus; reads no values
zdoctor --help
```

`zdoctor` examines these items:

- The install path `~/.config/zsh`, the modules that it can read, and `compinit`
- The required and optional tools, and the minimum fzf version 0.68.0
- The glyphs, the output mode and the cause of plain output
- The status of `fzf`, `zoxide`, `cgm`, `npkg` and the global aliases

Each line starts with `ok:`, `warning:`, `fail:` or `note:`. Rich output adds color to these words. If there is a failure, the exit status is not zero. If there are only warnings, the exit status is 0.

- If the fzf integration is blocked, the check fails, also when the fzf version is correct. If the shell did not start the integration, for example in `zsh -i -c`, `zdoctor` prints a note.
- `--network` uses `ZSH_HTTP_CONNECT_TIMEOUT` and `ZSH_HTTP_MAX_TIME`.
- `--secrets` sends only a D-Bus `Peer.Ping`. It does not unlock Secret Service or read credentials.

## Function reference

### Working across machines

A workspace is a directory that has a name in `zwork`. Use the same short name on each machine. On each computer, go to the project checkout and run `zwork save app` one time. Then use these commands from a different directory:

```zsh
zwork list                 # show the paths and find missing directories
zwork run app git status   # run a command there and stay in the current directory
zwork run app make test    # run the tests of the project, if it has this target
zwork go app               # go to the checkout
zwork --pick app           # start the picker with a part of a name or path
zwork path app             # print only the path, also if the directory is missing
zwork check                # report missing directories; returns 1 if there is one
```

**Lists.** `zwork` without arguments is the same as `zwork list`. Rich output puts the names in a column and shows `[missing]` for a missing path. `check` also shows how many directories are available. Plain output has the full name, a tab and the absolute path on each line. For a long path, use `zwork path NAME`. If a subcommand or a name has an incorrect letter, `zwork` can suggest a name.

**Picker.** `zwork --pick` shows all workspaces. If you give a query, the picker starts with it. Press Ctrl+U to clear the query, Enter to go to the workspace, or Escape to stay in the current directory. The picker operates only in an interactive terminal with a [supported fzf version](/docs/finders/#fzf-requirement-and-startup). The other subcommands do not use fzf.

**Run.** `zwork run` starts a subshell, goes to the directory and runs the command with its arguments. It returns the exit status of the command. Use quotes as usual. Your shell expands globs and applies redirections before the command runs. Run a build only in a checkout that you trust.

If the location of a project is the same on all machines, add it to [workspaces.conf](https://github.com/Thundernirmal/zsh/blob/f67deb9f881f87a9e4ed7a60d504b775764cdf52/workspaces.conf) and commit the file. The entry `shell` is an example. It points to this repository.

```text
shell .config/zsh
app projects/My App
```

These rules apply to each line:

- A line has a name, a space or tab, and a path.
- A name starts with an ASCII letter or digit. It can also contain dots, underscores and hyphens.
- A path is absolute, or relative to the home directory.
- Do not put quotes around spaces in a path. Shell variables, tildes and command substitutions have no special effect.
- `zwork` ignores empty lines and lines that start with `#`.
- If a line is not valid, `zwork` stops and shows its location.

`zwork save NAME` adds the current directory to `~/.config/zsh/workspaces.local.conf`. Git ignores this file. `zwork` loads it last. Thus a local name has priority over a shared name. In one file, the last definition has priority.

`save` does not replace a local name and does not write through a symlink. To change or remove a local name, edit the file. The next `zwork` command uses the change. These files contain only names for directories that exist. You must clone or copy the projects separately.

To compare two setups, save a snapshot on one machine. Copy it to the other machine with your usual tool.

```zsh
zmachine snapshot > ~/laptop.txt
# On the other machine
zmachine compare ~/laptop.txt
```

- `zmachine` and `zmachine show` print a summary. It contains the OS type, architecture, Zsh version, Git revision of the configuration, active themes, available tools and missing tools. The list shows alternatives such as `fd` and `fdfind` separately. The revision is `HEAD` and does not include local edits. To examine the integrations, use [zdoctor](/docs/commands/#zdoctor).
- `zmachine snapshot` prints sorted `key=value` lines. They do not contain host names, workspace paths or credentials. The command only examines if each tool is available. It does not read the versions of the tools or connect to other machines. Read the list of software before you share it.
- `zmachine compare FILE` prints the saved values with `-` and the current values with `+`. The exit status is 0 for no difference, 1 for differences and 2 for invalid input. A snapshot with a different format is invalid input.

### General helpers

| Command | Function |
|---|---|
| `extract [--keep] [--destination <dir>] <archive>` | Extract a supported archive |
| `mkcd <dir>` | Make a directory and go into it |
| `ff [--pick] [options] <pattern> [path]` | Find files by name without regard to letter case. `--pick` opens a match. |
| `ft [--pick] [options] <pattern> [path]` | Search text in files. `--pick` opens a match at its line. |
| `peek <file>` | Show the first 200 lines with `bat`, `batcat` or `sed`. For a longer file, a message goes to standard error. |
| `headers <url>` | Follow the redirects and print the HTTP response headers |
| `weather` | Print the default forecast from `wttr.in` through HTTPS |
| `fanprofile` | Show the performance profile from Linux ACPI or the ASUS fan interface |
| `dusage [path] [count]` | Show the size of each entry in a directory, the largest first (default count: 20) |
| `bigfiles [path] [count]` | Show the largest files in a directory and its subdirectories (default count: 20) |
| `ports [port\|process]` | Show the listening sockets and the processes that use them |
| `myip` | Show the public IPv4 or IPv6 address through HTTPS |
| `path` | Print the entries of `PATH`, also the empty entries |
| `croot` | Go to the root directory of the current Git repository |
| `gitcount` | Count commits by contributor, without merge commits |
| `fkill [--all] [signal]` | Select processes and send them a signal (default: `SIGTERM`) |
| `fbr [query]` | Select a Git branch, then go to its worktree or check it out |
| `zdoctor [--network] [--secrets]` | Find problems in the setup and the integrations |

**These rules apply to all functions of this configuration:**

- Each function accepts `-h` and `--help`. The help text explains each option.
- For incorrect usage, the exit status is usually 1. For `zwork` and `zmachine`, it is 2.
- An error message starts with the name of the command in lowercase letters. The messages of the shared fzf check start with `zsh config:`.
- `extract`, `ff`, `ft`, `fkill`, `fbr`, `zhelp`, `zdoctor` and `tips` print a short error message for an unknown option. It has a `Usage:` line and refers to `--help`. It can also suggest an option after `Did you mean:`.
- Without arguments, `ztheme`, `npkg` and `cgm` print the usage text to standard output and return 0.
- In `extract`, `ff` and `ft`, `--` ends the options.
- `headers`, `myip` and `weather` have a maximum time of 5 seconds to connect and 15 seconds in total. To change these times, set `ZSH_HTTP_CONNECT_TIMEOUT` and `ZSH_HTTP_MAX_TIME` to positive integers.

#### extract

`extract` supports these file types:

```text
.tar.gz  .tar.bz2  .tar.xz  .tar.zst  .tar.lzma  .tar.lz  .tar
.tbz  .tbz2  .tgz  .txz  .tzst
.zip  .rar  .7z
.gz  .bz2  .xz  .lzma  .zst  .Z
```

The letter case of the suffix is not important. The exception is `.Z`, which must be uppercase.

**Caution:** By default, `extract` removes a single `.gz`, `.bz2`, `.xz`, `.lzma` or `.Z` file after a successful decompression. It keeps archives and `.zst` files.

- `--keep` (`-k`) keeps the compressed file.
- `--destination <dir>` (`-C`) extracts into a directory that exists.
  - For a single compressed file, such as `.gz`, it keeps the input. It does not replace a file in the destination. The new file has the same permissions as the input.
  - **Caution:** For an archive, such as `.tar.gz` or `.zip`, there is no such protection. `tar` replaces files that have the same name and does not ask. Other archive tools can ask you first.
- For a suffix with uppercase letters, such as `.Xz` or `.BZ2`, `extract` removes the suffix itself. It does not replace an output file that exists. If the input is a symlink, use `--destination`.
- `extract` looks for the necessary tool when you run it. For `.7z`, it tries `7z`, `7zz` and then `7za`.
- If a file name starts with `-`, put `--` before it.

#### ff and ft

**`ff`** uses `fd`, then `fdfind`, then `find`. It looks for the pattern in all parts of a name and ignores letter case. By default, it includes hidden entries and follows symlinks. It does not search `.git` directories, unless the search path is `.git`.

```text
--hidden, --no-hidden   Include or do not include hidden entries
--follow, --no-follow   Follow or do not follow symlinks
--no-ignore             Include .git directories. With fd, also include ignored files
--pick                  Select a match in a picker
```

If `ff` uses `find`, `--no-ignore` prints a message, because `find` does not read ignore files. The output has the same path type that you typed, relative or absolute. `ff` prints each result immediately. If there is no match, it returns 1.

**`ft`** uses `rg`. If `rg` is not installed, it uses recursive `grep -E`, which does not search binary files. By default, `rg` does not search hidden or ignored files and does not follow symlinks. `grep` always searches hidden and ignored files, and prints a message if an option has no effect.

```text
--hidden             Include hidden files
--no-ignore          Include ignored files
--follow             Follow symlinks
-F, --fixed-strings  Use the pattern as literal text
-i, --ignore-case    Ignore letter case
-w, --word-regexp    Find whole words only
--pick               Select a match in a picker
```

Tab completes a file or a directory as the search path. Without `--pick`, the errors and the exit status come directly from `rg` or `grep`.

**`--pick`** completes the search first. Then it opens a picker with a preview. If there is no match, it prints `<cmd>: no matches for '<pattern>'` and returns 1. In that case, it does not open fzf.

- The selected file opens in `$VISUAL`, or in `$EDITOR` if `$VISUAL` is not set. If no editor is set, the command prints `path` or `path:line`.
- `ft --pick` opens the file at the correct line. The argument depends on the editor:

```text
vi, vim, nvim, nano, emacs, micro   +<line>
code, cursor, codium                --goto file:line
hx, zed, subl                       file:line (only the file name, if it contains ":")
```

- Escape opens no file and returns 0.
- `ft --pick` ignores the messages of `rg` about binary files. It keeps the matches with a line number, also those that come before a NUL byte. If there is only a message, the result is "no matches".
- The two pickers do not accept a newline in a file name. `ft --pick` also does not accept a tab in a file name. Tabs in the text of a file are permitted, and you can search all columns.
- `rg` or `grep` can report a search error (status 2) and also give valid matches. Then `ft --pick` shows the error, tells you that the results are not complete and opens the picker. If there are no matches, it returns the search error.
- An interruption or an invalid result stops the picker. For `ff --pick`, each search error stops the picker.

```zsh
ff --no-ignore config .
ff --pick config .
ft --hidden --no-ignore -F 'a.b' src
ft -w -i port README.md   # find Port, but not ports or report
ft --pick TODO src
extract --keep -- file.gz
```

#### fanprofile

`fanprofile` reads `/sys/firmware/acpi/platform_profile`. On older ASUS and TUF laptops, it reads `/sys/devices/platform/asus-nb-wmi/fan_boost_mode`:

| Value | Profile |
|---|---|
| `0` | `normal` |
| `1` | `overboost` |
| `2` | `silent` |

The command only reads the profile. It does not change it.

#### dusage, bigfiles, and path

- `dusage [path] [count]` shows the entries of one directory, also the dotfiles. The default count is 20. If an entry uses less than 1% but more than zero, the output is `<1%`.
- `bigfiles [path] [count]` also searches the subdirectories. The default count is 20. In rich output, the bars compare the files with the largest file in the list. Rich output shows paths relative to the path that you typed. Plain output shows absolute paths for scripts.
- If one of these commands cannot read an entry, it shows the available results. It also shows a warning that the scan is not complete, the number of errors and the first error. Rich output has a `Scan errors` row. Plain output writes to standard error. The exit status is not zero.
- `path` keeps empty `PATH` entries, which mean the current directory. Rich output shows them as `.` and plain output shows an empty line. Rich output also shows `(duplicate of #N)` in a weak color for an entry that occurs again.

#### ports and myip

- `ports [port|process]` uses `ss -tulnp`. It shows TCP before UDP and sorts by port. A number finds only that port. Other text finds process names. If there is no result, the exit status is 1.
- In rich output, `ports` shows equal rows, such as `SO_REUSEPORT` sockets, one time with a `×N` label. If you do not have permission to see a process, its name is `-`. Then the output suggests `sudo ss -tulnp`. Plain output keeps the columns of `ss`, with TCP first.
- `myip` sends a request to `https://ifconfig.me/ip`. It makes sure that the response is an IPv4 or IPv6 address. If a login page or a different response comes back, it shows an error message.

#### fkill and fbr

**`fkill [--all|-a] [signal]`** operates only in an interactive terminal. The default signal is `SIGTERM` (`15`). You can give a number or a name, such as `15`, `-15`, `TERM` or `SIGTERM`. It shows only your processes, unless you use `--all`.

`fkill` sends `SIGTERM` to one process immediately. For `SIGKILL` (`9`), or for more than one process, it shows the processes and the signal and asks for a confirmation. It does not use `sudo` or a different method to get more privileges.

```zsh
fkill
fkill SIGTERM
fkill 9
fkill --all 15
```

**`fbr [query]`** shows the local and remote branches, with the newest commit first. The preview shows the log. Ctrl+P hides or shows it. If the repository has no branches, `fbr` returns 1 and does not open fzf.

- `*` shows the current branch. `[WT]` shows a local branch that is checked out in a different worktree.
- If you select a branch with `[WT]`, `fbr` goes to that worktree. If you select a remote branch, it goes to the worktree only if the local branch tracks that remote branch.
- If you select a different local branch, `fbr` switches to it.
- If you select a remote branch and there is no local branch with the same name, `fbr` makes a tracking branch.
- If a local branch with the same name tracks a different branch, `fbr` does not switch. It prints three safe `git switch` commands that you can use.
- `fbr` does not show the symbolic `HEAD` names of remotes. It shows true branches with a name such as `*/HEAD`.
