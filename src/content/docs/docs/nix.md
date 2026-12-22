---
title: "Nix Profiles and Pickers"
description: "Manage profiles, select packages, and compare outputs."
---

## Nix profile manager: npkg

`npkg` is defined only when `nix` is installed. The Nix version must support `nix profile add` and `nix profile upgrade --all`. `npkg` adds `--extra-experimental-features "nix-command flakes"` automatically.

### Commands

| Command | Behavior |
|---|---|
| `npkg add <pkg ...>` / `install` / `i` | Add packages |
| `npkg add` | Open the picker to add packages |
| `npkg find [--] [query ...]` / `pick` / `fzf` | Open the same picker with a query |
| `npkg search <query>` / `s` | Search nixpkgs without a picker |
| `npkg list` / `ls` | Show a table with `NAME VERSION ATTRIBUTE`, if `jq` is installed |
| `npkg remove <pkg ...>` / `rm` / `uninstall` / `delete` | Remove packages from the profile |
| `npkg remove` | Open the picker to remove packages |
| `npkg outdated` / `check` / `diff` | Compare the installed and the evaluated outputs |
| `npkg refresh` | Build the cache of nixpkgs attributes again |
| `npkg upgrade [pkg ...]` / `up` / `update` | Upgrade all packages or the packages that you name |
| `npkg help` | Show the help text |

**Arguments of `add`**

- `npkg add` changes a name without a prefix to `nixpkgs#<name>`. For example, `bat` becomes `nixpkgs#bat`. It does not change flake references and paths.
- If an argument starts with `-`, `npkg` sends all arguments to `nix profile add` without a change. Then write the full name, for example `nixpkgs#bat`, together with `--priority` or `--file`.

**Help and options**

- `refresh`, `outdated`, `check`, `diff`, `find`, `pick` and `fzf` process `-h` and `--help` before they use Nix or a cache.
- `refresh` and `outdated` have no other arguments. In `find`, put `--` before the text `-h` or `--help` to search for it.
- The other subcommands send their options directly to `nix`.

**`npkg list`**

- `npkg list` without arguments prints a small table. For this, `jq` must be installed and the JSON data of the profile must be valid.
- If you give an argument, such as `npkg list --profile ...`, or if one of these conditions is false, it runs `nix profile list`.

### Picker cache and dependencies

`npkg refresh` and `npkg outdated` use `jq`. The pickers of `add`, `find` and `remove` also must have a terminal and a supported `fzf` version.

- The list of attributes is in `${XDG_CACHE_HOME:-$HOME/.cache}/npkg/`. If `XDG_CACHE_HOME` is a relative path, `npkg` uses `$HOME/.cache`.
- If the cache is older than 24 hours, the `add` and `find` pickers update it. `remove` does not use the cache. It reads the JSON data of the installed profile.
- An update writes temporary files first and then replaces the cache in one step. If the update fails (for example, without a network), the `add` and `find` pickers show a warning. Then they use the old cache. They fail only if there is no cache.
- Tab completion reads the cache if it exists. It does not start Nix.
- In a picker that accepts more than one package, Tab selects a package. The footer shows the number of selected packages.

### Outdated semantics

`npkg outdated` examines each active element of the profile, also custom flakes. It does not examine inactive elements. For each element, it compares the installed store paths with the outputs that Nix evaluates now:

| State | Meaning |
|---|---|
| `current` | The installed and the evaluated outputs are the same |
| `change available` | The outputs are different. The cause can be an upgrade, a downgrade, a rebuild or a changed input. |
| `unknown` | The profile data or the evaluation is not complete |

- The versions are only for your information. They do not control the state.
- A pinned flake reference stays `current`, because `npkg upgrade` cannot change a pin. To remove the pin, install the package again from a reference without a lock.
- An active element that has only a store path, or that Nix cannot evaluate, has the state `unknown`. The summary is then partial and the exit status is not zero. If the JSON data of the profile is not valid, the command fails.
- A maximum of 8 evaluations run at the same time. Plain output has the sequence of the profile. Rich output shows the changed and unknown rows first. On a short terminal, it removes only `current` rows and shows `+N current not shown`.
- Captured queries run in isolated `setsid` sessions. `npkg` uses Linux `/proc` to identify them. Thus `INT` (`130`), `TERM` (`143`) and `HUP` (`129`) stop the evaluations and remove the temporary files. They do not stop other background jobs. This control does not include the shared Nix daemon or child processes that intentionally detach.
