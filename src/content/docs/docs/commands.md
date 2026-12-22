---
title: "Command Discovery and Helpers"
description: "Find commands and learn the helpers behind them."
---

## Command discovery

### zhelp

`zhelp` searches public functions, aliases, and multi-step action entries:

```zsh
zhelp                  # interactive fzf palette, or plain table
zhelp package          # search catalogue fields
zhelp upkg             # exact command record
zhelp --all npkg       # include unavailable commands
zhelp --plain file     # deterministic plain output
zhelp -- --network     # find a flag in command usage
zhelp --help
```

- **Availability filtering:** By default, commands unavailable on this machine are hidden; plain listings note how many were hidden and point to `zhelp --all`. If a query matches only unavailable commands, `zhelp` names them, suggests `zhelp --all <query>`, and returns 1. Disabled global aliases report `opt-in; export ZSH_GLOBAL_ALIASES=1 before startup`.
- **Search and ranking:** Queries match anywhere inside command names (`kill` finds `fkill`) and at word boundaries in categories, summaries, and usage strings (never examples). Exact name matches rank first, then prefix matches, name substrings, and remaining matches. Multi-word queries match as a phrase (`zhelp cgm env` finds `cgm-env`). When nothing matches, up to five `Close matches:` are suggested.
- **Action entries:** `upkg-plan`, `npkg-remove`, `cgm-env`, `cgm-status`, and `cgm-check` expose common subcommand workflows and disappear when their parent command is unavailable (`cgm-check` additionally requires `gdbus` even when `cgm` is available).
- **Interactive palette:** Shows aligned command, category, and summary columns. Pressing Enter places the editable example in the command buffer without executing it. A CLI query seeds the filter. When only the usage text matches, the row shows that syntax in place of the summary. Clear the search box to browse the full eligible catalogue. Ctrl+P toggles usage previews, Ctrl+/ toggles wrapping, and Escape leaves the buffer unchanged. Falls back to plain output when fzf or a terminal is unavailable.

### tips

`tips` prints short, actionable reminders filtered to the tools installed on your machine (hook-free and loaded on first use):

```text
tip: Run mkcd <dir> to create and enter a directory
```

| Command | Result |
|---|---|
| `tips` | One random tip, never repeating the previous tip in this session |
| `tips --all` | Every tip available on this machine, one per line |
| `tips <query>` | Case-insensitive phrase search across available tips |
| `tips --help` | Show usage |

Unmatched queries print `tips: no tips matched: <query>` to stderr and return 1.

### zdoctor

`zdoctor` diagnoses setup and integration health without modifying anything:

```zsh
zdoctor              # local checks only
zdoctor --network    # also probe myip and weather endpoints
zdoctor --secrets    # also ping Secret Service via gdbus (never reads values)
zdoctor --help
```

- Checks the `~/.config/zsh` install path, module readability, `compinit` readiness, required and optional tools, `fzf >= 0.68.0`, glyph resolution, output mode (with plain-mode reason), and integration status (`fzf`, `zoxide`, `cgm`, `npkg`, global aliases).
- Each line is prefixed with `ok:`, `warning:`, `fail:`, or `note:` (styled in rich terminals; bare lines when piped). Returns nonzero if any failure is present; warnings alone return 0.
- A blocked fzf integration fails even if the binary version is valid; an unchecked integration (such as in `zsh -i -c`) is reported as a note.
- `--network` respects `ZSH_HTTP_CONNECT_TIMEOUT` and `ZSH_HTTP_MAX_TIME`. `--secrets` sends only a D-Bus `Peer.Ping` and never unlocks or reads credentials.

## Function reference

### Working across machines

Use the same short project name on every machine. From a project checkout on each computer, run `zwork save app` once. Then try these from another directory.

```zsh
zwork list                 # inspect paths and spot missing directories
zwork run app git status   # stay in the current directory
zwork run app make test    # run the project's test target if it has one
zwork go app               # enter the checkout
zwork --pick app           # start with a name or path fragment
zwork path app             # print just the path, even if the directory is missing
zwork check                # report missing directories and return 1 if any are missing
```

`zwork` defaults to `list`. Rich terminals show aligned names, mark missing paths with `[missing]`, and show an availability count for `check`. Piped or plain listings keep the full name and absolute path separated by a tab. Try `zwork path NAME` for a long path. A mistyped action or name can suggest a close match.

Use `zwork --pick` to browse all workspaces. Optional words seed the search. Clear the query with Ctrl+U, press Enter to switch or Esc to stay put. The picker requires an interactive terminal and [supported fzf](/docs/finders/#fzf-requirement-and-startup). The other actions work without fzf. `run` passes the command and arguments directly to a subshell after changing directory and returns the command's status. Quote arguments as usual. The parent shell expands globs and handles redirections before the command runs. Only run builds in checkouts you trust.

For projects with a common layout, add lines to [workspaces.conf](https://github.com/Thundernirmal/zsh/blob/cd515399c9b1075b14c00f48dc434320ad419b08/workspaces.conf) and commit them to your shared config. The included `shell` entry points to this repository.

```text
shell .config/zsh
app projects/My App
```

Each line has a name, whitespace and a literal path. Names start with an ASCII letter or digit and may also contain dots, underscores and hyphens. Paths are absolute or relative to the home directory. Leave spaces unquoted. Shell variables, tildes and command substitutions stay literal. Blank lines and lines starting with `#` are ignored. A malformed record blocks loading and reports its location.

`zwork save NAME` appends the current directory to the Git-ignored `~/.config/zsh/workspaces.local.conf`. This file loads last, so a local entry overrides a shared name. Within each file the last definition wins. Save refuses to overwrite a local name or append through a symlink. Edit the local file to move or remove a mapping. Changes take effect on the next call. These files map existing directories, so clone or transfer the projects separately.

To compare setups, save a snapshot on one machine and transfer it to the other using your usual file transfer tool.

```zsh
zmachine snapshot > ~/laptop.txt
# On the other machine
zmachine compare ~/laptop.txt
```

`zmachine` or `zmachine show` summarizes the OS type, architecture, Zsh version, config Git revision, active UI and fzf themes, and available or missing tools. Alternatives such as `fd` and `fdfind` are listed separately. The revision tracks HEAD, excluding local edits. Use [zdoctor](/docs/commands/#zdoctor) for integration checks.

`zmachine snapshot` emits sorted `key=value` records without hostnames, workspace paths or secrets. It checks command availability locally without probing tool versions or contacting other machines. Review the software inventory before sharing it. `zmachine compare FILE` prints saved values with `-` and current values with `+`. It returns 0 for a match, 1 for differences and 2 for invalid input, including incompatible snapshot formats.

### General helpers

| Command | Purpose |
|---|---|
| `extract [--keep] [--destination <dir>] <archive>` | Unpack a supported archive |
| `mkcd <dir>` | Create a directory and enter it |
| `ff [--pick] [options] <pattern> [path]` | Find filenames case-insensitively; `--pick` opens a match |
| `ft [--pick] [options] <pattern> [path]` | Search file contents; `--pick` opens a match at its line |
| `peek <file>` | Preview the first 200 lines (`bat`/`batcat` or `sed`); notes on stderr if longer |
| `headers <url>` | Follow redirects and print HTTP response headers |
| `weather` | Print the default HTTPS forecast from `wttr.in` |
| `fanprofile` | Show the Linux ACPI or ASUS fan performance profile |
| `dusage [path] [count]` | Rank immediate entries by disk usage (default 20) |
| `bigfiles [path] [count]` | Rank files recursively by size (default 20) |
| `ports [port\|process]` | Show listening sockets and owning processes |
| `myip` | Show the public IPv4/IPv6 address over HTTPS |
| `path` | Print `PATH` entries, preserving empty components |
| `croot` | `cd` to the current Git repository root |
| `gitcount` | Count non-merge commits by contributor |
| `fkill [--all] [signal]` | Pick processes and send a signal (default `SIGTERM`) |
| `fbr [query]` | Pick a Git branch; enter its worktree or check it out |
| `zdoctor [--network] [--secrets]` | Diagnose setup and integration status |

**Shared CLI conventions:**
- All helpers support `-h`/`--help` and generally return 1 on usage errors. `zwork` and `zmachine` return 2 for usage errors. Errors are prefixed with the lowercase command name (shared fzf guard errors use `zsh config:`).
- Unknown options to `extract`, `ff`, `ft`, `fkill`, `fbr`, `zhelp`, `zdoctor`, and `tips` print a short error with optional `Did you mean:` suggestions, a `Usage:` line, and a `--help` pointer. `ztheme`, `npkg`, and `cgm` with no arguments print usage on stdout and return 0.
- Use `--` to end option parsing in `extract`, `ff`, and `ft`.
- Network helpers (`headers`, `myip`, `weather`) use 5s connect / 15s total timeouts. Override with positive integer `ZSH_HTTP_CONNECT_TIMEOUT` and `ZSH_HTTP_MAX_TIME`.

#### extract

Supports `.tar.gz`, `.tar.bz2`, `.tar.xz`, `.tar.zst`, `.tar.lzma`, `.tar.lz`, `.tar`, `.tbz`, `.tbz2`, `.tgz`, `.txz`, `.tzst`, `.zip`, `.rar`, `.7z`, `.gz`, `.bz2`, `.xz`, `.lzma`, `.zst`, and `.Z`. Suffixes match case-insensitively except uppercase `.Z`.

- Bare `.gz`, `.bz2`, `.xz`, `.lzma`, and `.Z` files are removed after successful decompression by default. `.zst` inputs are kept.
- `--keep` (`-k`) preserves bare compressed inputs.
- For mixed-case or uppercase variants such as `.Xz` and `.BZ2`, `extract` strips the suffix itself and refuses to overwrite existing output. Use `--destination` for symlink inputs.
- `--destination <dir>` (`-C`) extracts into an existing directory and implies `--keep` for bare compressed files, refusing to overwrite an existing destination file and preserving input permissions.
- Format-specific unpackers are checked when invoked (`.7z` tries `7z`, `7zz`, `7za`). Use `--` before leading-dash filenames.

#### ff and ft

- **`ff`** prefers `fd`, then `fdfind`, then `find`. It matches case-insensitive substrings, includes hidden entries, follows symlinks, and skips `.git` directories by default (unless `.git` itself is the search path). Flags: `--hidden`/`--no-hidden`, `--follow`/`--no-follow`, `--no-ignore` (includes `.git` and ignored files on `fd`; `find` warns that it has no ignore-file filtering), and `--pick`. Output matches the path style you typed (relative vs absolute), streams without buffering, and returns 1 when nothing matches.
- **`ft`** prefers `rg`, falling back to recursive `grep -E` (skipping binaries). `rg` excludes hidden/ignored files and does not follow symlinks by default; `grep` already searches hidden/ignored files and notes redundant flags. Flags: `--hidden`, `--no-ignore`, `--follow`, `-F`/`--fixed-strings`, `-i`/`--ignore-case`, `-w`/`--word-regexp` (whole words), and `--pick`. Tab completes a file or directory as the search root. Without `--pick`, both backends preserve native errors and exit statuses.
- **`--pick`** runs the search to completion, then opens an fzf chooser with preview (if nothing matches, it prints `<cmd>: no matches for '<pattern>'` and returns 1 without opening fzf). Selecting a row opens it in `${VISUAL:-$EDITOR}` (printing `path` or `path:line` if neither is set). `ft --pick` jumps to the matching line for common editors (`vi`/`vim`/`nvim`/`nano`/`emacs`/`micro` with `+<line>`; `code`/`cursor`/`codium` with `--goto file:line`; `hx`/`zed`/`subl` with `file:line`, falling back to file-only if the filename contains `:`). Escape returns 0 and opens nothing.
- **Search results:** `ft --pick` skips ripgrep's binary-file notices and keeps numbered matches, including any emitted before a late NUL byte. A notice on its own counts as no matches. Both pickers reject newlines in filenames. `ft --pick` also rejects tabs in filenames and keeps all columns of tabbed file contents searchable.
- **Incomplete searches:** If `rg` or `grep` reports a search error (status 2) but returns valid matches, `ft --pick` keeps the diagnostic, warns that results are incomplete, and lets you select or cancel as usual. With no matches, it returns the search error. Interruptions and malformed results stop the picker. `ff --pick` still stops on any backend error.

```zsh
ff --no-ignore config .
ff --pick config .
ft --hidden --no-ignore -F 'a.b' src
ft -w -i port README.md   # match Port, skip ports and report
ft --pick TODO src
extract --keep -- file.gz
```

#### fanprofile

Reads `/sys/firmware/acpi/platform_profile`, falling back on older ASUS/TUF laptops to `/sys/devices/platform/asus-nb-wmi/fan_boost_mode`:

| Raw value | Profile |
|---|---|
| `0` | `normal` |
| `1` | `overboost` |
| `2` | `silent` |

Read-only; it never changes the profile.

#### dusage, bigfiles, and path

- `dusage [path] [count]` ranks immediate entries (including dotfiles, default 20). Non-zero shares under 1% display as `<1%`.
- `bigfiles [path] [count]` ranks files recursively (default 20). Rich bars scale to the largest listed file and display paths relative to the path you typed; plain output keeps absolute paths for scripts.
- Both retain readable results when an entry or subtree cannot be read, print an incomplete-scan warning plus error count and first error (`Scan errors` row in rich mode; stderr in plain mode), and return nonzero.
- `path` preserves empty `PATH` components (which mean the current directory), rendering them as `.` in rich mode and empty lines in plain mode. Rich mode dims duplicate entries with `(duplicate of #N)`.

#### ports and myip

- `ports [port|process]` wraps `ss -tulnp`, listing TCP before UDP sorted by port. A numeric argument matches an exact port; other text matches process names (unmatched filters return 1). Rich mode collapses identical rows (such as `SO_REUSEPORT` listeners) with a `×N` badge and hints at `sudo ss -tulnp` when owners are hidden as `-`. Plain mode preserves native `ss` columns (TCP first).
- `myip` queries `https://ifconfig.me/ip` and validates that the response is a real IPv4 or IPv6 address, failing with a diagnostic on captive portals or unexpected replies.

#### fkill and fbr

- **`fkill [--all|-a] [signal]`** requires an interactive terminal and defaults to `SIGTERM` (`15`). Accepts numeric or named signals (`15`, `-15`, `TERM`, `SIGTERM`), listing your processes unless `--all` is given. A single `SIGTERM` sends immediately; `SIGKILL` (`9`) or multi-select asks for confirmation with targets and signal before sending. No privilege escalation is attempted.

```zsh
fkill
fkill SIGTERM
fkill 9
fkill --all 15
```

- **`fbr [query]`** lists local and remote branches by recent commit with a log preview (Ctrl+P toggles it), optionally seeded with `<query>`. Returns 1 without opening fzf in repos with no branches yet. The current branch has a `*` marker. Local branches checked out in another Git worktree show a `[WT]` badge and `cd` into that worktree on selection (selecting a remote branch enters that worktree only if the local branch tracks it). Otherwise, selecting a local branch switches to it, and selecting a remote branch creates a tracking branch when no same-named local branch exists; if a same-named local branch tracks something else, `fbr` refuses and prints the three safe `git switch` alternatives. Symbolic remote `HEAD` aliases are omitted while real `*/HEAD` branches remain selectable.
