---
title: "Package Workflows"
description: "Check, search, upgrade, and clean with upkg."
---

## Package manager: upkg

`upkg` finds the installed package managers each time you run it. It gives you one interface to find updates, search, upgrade and clean up packages. Checks, searches, plans and cleanup previews do not install or remove packages. But the package managers can connect to the network or update their caches.

### Detection

The default sequence of the active managers is:

1. The first available system package manager: `paru`, then `pacman`, then `apt`, then `dnf`
2. `brew`
3. `flatpak`
4. Nix, through `npkg`
5. Global `npm`

If there is more than one system package manager, the others are alternates. `upkg managers` shows them. To use an alternate, give its ID with `--only <id>`.

### Commands

| Command | Behavior |
|---|---|
| `upkg` | Show the available updates |
| `upkg outdated` / `check` / `list` | Show the available updates, the same as `upkg` |
| `upkg search <query>` | Search the selected managers |
| `upkg plan` | Show the available updates. It does not calculate the full upgrade. |
| `upkg upgrade` / `up` / `update` | Upgrade the packages of the selected managers |
| `upkg clean` | Remove unused packages and the caches of the managers |
| `upkg managers` | Show the active managers and the alternates |
| `upkg help` | Show the help text |

For an unknown command or option, `upkg` prints a short message to standard error and returns 1. The message has a `Usage:` line and refers to `upkg --help`. It can also suggest a name after `Did you mean:`. For an unsupported manager ID, it shows the supported IDs and the managers on this machine.

### Flags

| Option | Behavior |
|---|---|
| `--only <ids>` / `--only=<ids>` | Use only these manager IDs, in the given sequence. Put commas between them. |
| `--skip <ids>` / `--skip=<ids>` | Do not use these manager IDs. Put commas between them. |
| `--sudo` | Authorize system upgrades or cleanup with root privileges |
| `--dry-run` | Show the updates for `upgrade`, or preview `clean` |
| `--parallel` | Run the queries of `outdated`, `plan` and `search` at the same time. It has no effect on commands that change packages. |

The supported IDs are `apt`, `dnf`, `pacman`, `paru`, `brew`, `flatpak`, `nix` and `npm`. If a list is empty or has an empty item, `upkg` stops before it starts a manager.

By default, `--parallel` is off. Then Ctrl+C cancels only the manager that runs, and the others do not start. With `--parallel`, `upkg` prints each result as soon as possible, but always in the sequence of the managers.

`plan` and `upgrade --dry-run` only show the updates. The native upgrade command finds dependencies, replacements, removals and conflicts later. Read its questions carefully, especially those of APT `full-upgrade`.

### Check and upgrade backends

| Manager | Check for updates | Upgrade |
|---|---|---|
| `apt` | `apt list --upgradable` | `apt -o APT::Update::Error-Mode=any update`, then `apt full-upgrade` |
| `dnf` | `dnf check-update` | `dnf upgrade --refresh` |
| `pacman` | `checkupdates --nocolor` if it is installed, or cached `pacman -Qu` | `pacman -Syu` |
| `paru` | `paru -Qu` (with its configured scope) | `paru -Syu` |
| `brew` | `brew outdated` | `brew upgrade` |
| `flatpak` | `flatpak remote-ls --updates --all` | `flatpak update` |
| `nix` | `npkg outdated` | `npkg upgrade` |
| `npm` | `npm outdated -g --depth=0 --json=false --parseable=false --color=false` | `npm update -g` |

**Privileges**

- `upkg` does not answer the questions of a package manager. It does not add `-y` or `--noconfirm`.
- `upkg` uses `sudo` only if you give `--sudo`.
- `apt`, `dnf` and `pacman` upgrades must have root privileges or `--sudo`.
- For a `paru` upgrade, you must also give `--sudo`. But `upkg` starts `paru` without `sudo`, because `paru` gets the privileges itself.
- `brew` and `npm` always run without `sudo`. If you cannot write to the npm prefix, `upkg` tells you how to set a prefix in your home directory.

**APT.** The check uses the local metadata. If `apt update` reports an error in a repository, the upgrade stops before `full-upgrade`.

**DNF.** `upkg` supports DNF4 and DNF5. The exit status `100` means that updates are available. After a successful query, `upkg` removes the DNF5 progress text `Updating and loading repositories:` from standard error. After a failure, it keeps all lines.

**Pacman**

- `upkg` uses `checkupdates` if it is installed. This tool updates a private temporary database.
- If `checkupdates` fails, the check fails. `upkg` does not change to cached data.
- Without `checkupdates`, `upkg` uses `pacman -Qu` and shows that the data is cached.

**Paru**

- `paru` uses the scope in its `paru.conf` file (`Mode`, `AurOnly`, `RepoOnly` and `Devel`). `upkg` shows that the repository data is cached.
- For current repository data, run `checkupdates` directly. Do not run `pacman -Sy` alone.

**Flatpak.** `--all` includes updates for extensions and for other architectures. It uses your default user and system scope.

**npm.** `upkg` replaces the inherited JSON and parseable settings to get a table without color. If the exit status is `1`, but there is a valid table and only warnings or notices, updates are available. An error is a failure.

**Nix.** The rich table of the changes is below the Nix heading. `outdated` and `plan` use `jq`. `upgrade` does not use it. The cleanup uses `nix-collect-garbage`.

These are the native documents: [DNF4 reference](https://dnf.readthedocs.io/en/latest/command_ref.html), [DNF5 manual](https://dnf5.readthedocs.io/en/latest/dnf5.8.html), [Paru manual](https://github.com/Morganamilo/paru/blob/master/man/paru.8), [checkupdates manual](https://man.archlinux.org/man/checkupdates.8.en).

### Search behavior

A search can have more than one word. `upkg` puts all results in one table with the columns `manager`, `package`, `version` and `description`:

```zsh
upkg search ripgrep
upkg search ripgrep --only=nix
upkg search ripgrep viewer --only=brew,npm
```

- **Format:** In rich output, a long package name has `...` in the middle. A long version or description has `...` at the end, and a description stops between two words. A wide terminal shows the full Nix versions with a date. `upkg` replaces control characters. Plain output shows all text.
- **Messages:** The warnings and errors of the managers go to standard error. They do not become rows of the table. DNF, the Arch tools and npm run without color, in a format that `upkg` can parse.
- **Nix:** The search operates if `nix` is installed. You do not have to run `npkg` first.
  - `upkg` removes the prefix `legacyPackages.<system>.`. Then the names agree with `npkg add`.
  - `upkg` uses `--quiet`. It does not show `evaluation warning:` messages after a successful or empty search. After a failure, it keeps all messages. Refer to the [Nix logging options](https://nix.dev/manual/nix/2.34/command-ref/new-cli/nix3-search.html#logging-related-options).
- **Homebrew:** `upkg` searches formulae and casks separately. It gets the details of a maximum of 50 results for each type. If there are more results, it shows a message.
- **Failure:** If one manager fails, the others continue. Ctrl+C stops the remaining managers. The summary then shows the results that are available.

### Cleanup policy

**Caution:** `upkg clean` removes packages and caches. Run `upkg clean --dry-run` first.

| Manager | Unused packages | Cache or store |
|---|---|---|
| `apt` | `apt autoremove` | `apt autoclean` |
| `dnf` | `dnf autoremove` | `dnf clean all` |
| `pacman` | `pacman -Rs --` on the orphans from `pacman -Qtdq` | `pacman -Sc` |
| `paru` | `paru -c` | `paru -Sc` |
| `brew` | `brew autoremove` | `brew cleanup` |
| `flatpak` | `flatpak uninstall --unused --user`, then `--system` | The uninstall command includes this step |
| `nix` | *(none)* | `nix-collect-garbage` |
| `npm` | Remove the keys that `npm cache npx ls` shows | `npm cache verify` |

- `upkg` uses only the commands of the managers. It does not delete project files, user settings, application data or generations of a Nix profile. You can thus roll back a Nix profile. For Flatpak, it does not use `--delete-data`.
- `dnf clean all` removes all cached metadata and RPM files, also the valid ones. DNF must download them again later.
- `--dry-run` uses safe checks without root privileges if the manager supports them. If not, it prints `would run`. It does not use `sudo`, and `--sudo` is not necessary.
- Flatpak updates and the system cleanup can ask for authorization through polkit. The user cleanup and the system cleanup are separate steps.
- Older npm versions do not have `cache npx`. For these versions, `upkg` runs `npm cache verify` and reports a partial result.

### Results and exit status

If one manager fails, the others continue. If you cancel the command (`INT` `130`, `TERM` `143` or `HUP` `129`), the remaining managers and steps stop. `upkg` then also prints a summary. If the state of a selected manager is `partial`, `failed` or `blocked`, the exit status is not zero.

| State | Meaning |
|---|---|
| `up to date` | The check is complete and there are no updates |
| `updates available` | The check is complete and there are updates |
| `upgraded` | The upgrade was successful |
| `cleaned` | All cleanup steps were successful |
| `planned` | The cleanup preview is complete |
| `partial` | Some steps were successful and others failed |
| `cancelled` | A signal stopped the command, and the remaining steps did not run |
| `failed` | A necessary step or a preview check failed |
| `blocked` | `--sudo` or a necessary function is missing |
| `skipped` | `--only` or `--skip` excluded the manager |

The messages of a query stay on standard error. A warning alone does not count as an update. If an Arch check has the status 1 and also shows messages, it is a failure.

### Elapsed time

Each package command prints the elapsed time of each manager and the total time. `upkg` uses the clock from the Zsh module `zsh/datetime`, which it loads on first use. `upkg help` and `upkg managers` do not print a time.

```text
Summary:
  apt: upgraded | elapsed 1m 42.3s
  brew: failed - brew upgrade failed | elapsed 4.7s
  npm: skipped | not run
Total elapsed (upgrade): 1m 47.2s
```

| Command | Label of the total time |
|---|---|
| `upkg`, `outdated`, `check`, `list` | `outdated` |
| `upkg plan`, `--dry-run`, `upgrade --dry-run` | `plan` |
| `upkg upgrade`, `up`, `update` | `upgrade` |
| `upkg clean` | `clean` |
| `upkg clean --dry-run` | `clean preview` |
| `upkg search <query>` | `search` |

- The time of a manager starts when `upkg` starts it and stops when it is complete. It includes network delays, questions and password entry.
- The total time starts with the detection of the managers and stops after the output. With `--parallel`, the times of the managers overlap. Then the total is almost the same as the time of the slowest manager.
- After Ctrl+C, the completed and the interrupted managers keep their times. The total time ends with `so far`.
- The times have one decimal place: `<0.1s`, `2.4s`, `1m 02.4s` or `1h 02m 03.4s`.
- If the clock is not available or goes back, the package work continues. The related times show `elapsed unavailable`.

### Examples

```zsh
upkg
upkg search ripgrep
upkg search ripgrep --only=nix
upkg managers
upkg managers --only=npm,flatpak
upkg plan --only=brew,npm
upkg upgrade --sudo --only=apt
upkg clean --dry-run
upkg clean --only=brew,npm
upkg clean --sudo --only=apt
```
