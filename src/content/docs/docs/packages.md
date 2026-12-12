---
title: "Package Workflows"
description: "Check, search, upgrade, and clean with upkg."
---

## Package manager: upkg

`upkg` detects installed package managers on each run and provides one interface for update inventories, search, upgrades, and manager-owned cleanup. Checks, searches, plans, and cleanup previews never install or remove packages, though native queries may contact the network or update caches.

### Detection

Default active order:

1. First available distro backend: `paru`, else `pacman`, else `apt`, else `dnf`
2. `brew`
3. `flatpak`
4. Nix (via `npkg`)
5. Global `npm`

Other installed distro backends remain selectable via `--only <id>` and are listed as alternates by `upkg managers`.

### Commands

| Command | Behavior |
|---|---|
| `upkg` | Package update inventory |
| `upkg outdated` / `check` / `list` | Same package update inventory |
| `upkg search <query>` | Search selected managers |
| `upkg plan` | Inventory available updates without resolving a transaction |
| `upkg upgrade` / `up` / `update` | Run selected upgrades |
| `upkg clean` | Remove unused packages and manager-owned caches |
| `upkg managers` | Show active managers and alternates |
| `upkg help` | Show command help |

Unknown commands or flags print a short stderr error with `Did you mean:` suggestions, a `Usage:` line, and a `upkg --help` pointer, returning 1. Unsupported manager IDs list both supported IDs and managers detected on this host.

### Flags

| Flag | Behavior |
|---|---|
| `--only <ids>` / `--only=<ids>` | Run only comma-separated manager IDs (in the order given) |
| `--skip <ids>` / `--skip=<ids>` | Exclude comma-separated manager IDs |
| `--sudo` | Authorize privileged distro upgrade or cleanup paths |
| `--dry-run` | Inventory updates for upgrade, or preview cleanup |
| `--parallel` | Run `outdated`, `plan`, and `search` queries concurrently (ignored by mutating commands) |

Supported IDs: `apt`, `dnf`, `pacman`, `paru`, `brew`, `flatpak`, `nix`, `npm`. Empty lists or empty comma-separated items are rejected before running any backend.

`--parallel` is off by default so Ctrl+C cancels only what has started; when enabled, results still print in manager order as each finishes.

`plan` and `upgrade --dry-run` run outdated inventories only—dependency resolution, replacements, removals, and conflicts happen later in the native upgrade command (review prompts carefully, especially APT `full-upgrade`).

### Check and upgrade backends

| Manager | Outdated check | Upgrade |
|---|---|---|
| `apt` | `apt list --upgradable` | `apt -o APT::Update::Error-Mode=any update`, then `apt full-upgrade` |
| `dnf` | `dnf check-update` | `dnf upgrade --refresh` |
| `pacman` | `checkupdates --nocolor` if installed, else cached `pacman -Qu` | `pacman -Syu` |
| `paru` | `paru -Qu` (configured scope) | `paru -Syu` |
| `brew` | `brew outdated` | `brew upgrade` |
| `flatpak` | `flatpak remote-ls --updates --all` | `flatpak update` |
| `nix` | `npkg outdated` | `npkg upgrade` |
| `npm` | `npm outdated -g --depth=0 --json=false --parseable=false --color=false` | `npm update -g` |

- **Privilege rules:** `upkg` never auto-confirms native prompts (`-y`, `--noconfirm`) or injects `sudo` implicitly. `apt`, `dnf`, and `pacman` upgrades require root or `--sudo`. `paru` also requires `--sudo` opt-in but runs unprefixed so Paru manages elevation. `brew` and `npm` always run unprefixed (an unwritable npm prefix prints a user-space setup hint).
- **APT:** Inventories use existing local metadata. Upgrades treat any `apt update` repository error as fatal and stop before `full-upgrade`.
- **DNF:** Supports DNF4 and DNF5 (treating exit `100` as updates available). Successful queries drop DNF5's `Updating and loading repositories:` progress block from stderr; failed queries keep all lines.
- **Pacman and Paru:** Pacman prefers `checkupdates` (refreshing a private temporary DB; failures stay failures with no silent fallback). Without it, cached `pacman -Qu` is labelled as cached. Paru honors its `paru.conf` scope (`Mode`, `AurOnly`, `RepoOnly`, `Devel`) and labels repo data as cached; run `checkupdates` directly for a separate fresh repo check (never `pacman -Sy` alone).
- **Flatpak:** `--all` includes extension and secondary-architecture update refs using your default user/system scope.
- **npm:** Overrides inherited JSON/parseable settings to get an uncolored table. Exit `1` with a valid table and only warnings/notices counts as updates available; errors remain failures.
- **Nix:** Embedded rich drift tables render under the Nix section heading. Outdated/plan requires `jq`; upgrade does not; cleanup requires `nix-collect-garbage`.

Native contracts: [DNF4 reference](https://dnf.readthedocs.io/en/latest/command_ref.html), [DNF5 manual](https://dnf5.readthedocs.io/en/latest/dnf5.8.html), [Paru manual](https://github.com/Morganamilo/paru/blob/master/man/paru.8), [checkupdates manual](https://man.archlinux.org/man/checkupdates.8.en).

### Search behavior

Search accepts multiple query words and merges results into one table (`manager`, `package`, `version`, `description`):

```zsh
upkg search ripgrep
upkg search ripgrep --only=nix
upkg search ripgrep viewer --only=brew,npm
```

- **Formatting:** Rich tables middle-truncate long package names, end-truncate versions and descriptions (word-aware for descriptions; wide terminals fit Nix date versions), and sanitize control sequences. Plain output keeps every cell whole.
- **Diagnostics:** Native warnings and errors stay on stderr and never become table rows. DNF, Arch, and npm run uncolored in parseable formats.
- **Nix:** Works directly whenever `nix` is installed (no need to run `npkg` first). Strips the `legacyPackages.<system>.` prefix so names match `npkg add`, passes `--quiet`, and hides `evaluation warning:` noise on successful/empty searches (failed searches keep all stderr; see [Nix logging options](https://nix.dev/manual/nix/2.34/command-ref/new-cli/nix3-search.html#logging-related-options)).
- **Homebrew:** Queries formulae and casks separately and caps follow-up metadata lookups at 50 each (printing a cap warning on very broad queries).
- **Failures & interrupts:** Other managers continue after a backend failure; Ctrl+C stops remaining managers while summarizing results already collected.

### Cleanup policy

`upkg clean` is mutating—preview first with `upkg clean --dry-run`.

| Manager | Unused phase | Cache or store phase |
|---|---|---|
| `apt` | `apt autoremove` | `apt autoclean` |
| `dnf` | `dnf autoremove` | `dnf clean all` |
| `pacman` | `pacman -Rs --` on `pacman -Qtdq` orphans | `pacman -Sc` |
| `paru` | `paru -c` | `paru -Sc` |
| `brew` | `brew autoremove` | `brew cleanup` |
| `flatpak` | `flatpak uninstall --unused --user`, then `--system` | Handled by uninstall pruning |
| `nix` | *(none)* | `nix-collect-garbage` |
| `npm` | Remove explicit keys from `npm cache npx ls` | `npm cache verify` |

- Uses manager-owned commands only—never deletes project files, user config, application data, or Nix profile generations (rollback history is preserved; Flatpak never passes `--delete-data`).
- Note that `dnf clean all` removes all cached metadata and RPMs (including valid ones), so later DNF runs must re-download them.
- `--dry-run` uses safe unprivileged probes where supported and prints `would run` otherwise; it never calls `sudo` or requires `--sudo`.
- Flatpak updates and system cleanup may request authorization through polkit. User and system cleanup are attempted as separate phases.
- Older npm versions without `cache npx` still run `npm cache verify` and report a partial result.

### Results and exit status

Ordinary backend failures let other managers continue, while cancellation (`INT` `130`, `TERM` `143`, `HUP` `129`) stops remaining managers/phases and still prints a summary. Any `partial`, `failed`, or `blocked` selected backend causes `upkg` to return nonzero.

| State | Meaning |
|---|---|
| `up to date` | Complete outdated check found no changes |
| `updates available` | Complete outdated check found changes |
| `upgraded` | Upgrade succeeded |
| `cleaned` | Every requested cleanup phase succeeded |
| `planned` | Cleanup preview completed |
| `partial` | Some phases succeeded and others failed |
| `cancelled` | Interrupted; remaining operations were stopped |
| `failed` | Required work or preview probe failed |
| `blocked` | Missing `--sudo` authorization or required capability |
| `skipped` | Excluded by `--only` or `--skip` |

Query diagnostics stay on stderr; a warning alone never counts as an update, and Arch status-1 checks with diagnostics remain failures.

### Elapsed time

Every package action prints per-manager and total elapsed time (using Zsh's `zsh/datetime` wall clock, loaded lazily on first use). `upkg help` and `upkg managers` print no timing.

```text
Summary:
  apt: upgraded | elapsed 1m 42.3s
  brew: failed - brew upgrade failed | elapsed 4.7s
  npm: skipped | not run
Total elapsed (upgrade): 1m 47.2s
```

| Invocation | Total label |
|---|---|
| `upkg`, `outdated`, `check`, `list` | `outdated` |
| `upkg plan`, `--dry-run`, `upgrade --dry-run` | `plan` |
| `upkg upgrade`, `up`, `update` | `upgrade` |
| `upkg clean` | `clean` |
| `upkg clean --dry-run` | `clean preview` |
| `upkg search <query>` | `search` |

Each manager's duration runs from dispatch to completion (including network waits, native confirmation prompts, and password entry); the total covers detection through rendering (so with `--parallel`, rows overlap and the total is close to the slowest manager). After Ctrl+C, completed and interrupted managers keep their times and the total ends in `so far`. Durations round to tenths (`<0.1s`, `2.4s`, `1m 02.4s`, `1h 02m 03.4s`). If the wall clock is unavailable or steps backward, package work continues and affected values show `elapsed unavailable`.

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
