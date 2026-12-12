---
title: "Nix Profiles and Pickers"
description: "Manage profiles, select packages, and compare outputs."
---

## Nix profile manager: npkg

`npkg` is defined only when `nix` is installed. It requires a modern Nix CLI supporting `nix profile add` and `nix profile upgrade --all` and enables `--extra-experimental-features "nix-command flakes"` automatically.

### Commands

| Command | Behavior |
|---|---|
| `npkg add <pkg ...>` / `install` / `i` | Add packages |
| `npkg add` | Open the install picker |
| `npkg find [--] [query ...]` / `pick` / `fzf` | Open a seeded install picker |
| `npkg search <query>` / `s` | Plain nixpkgs search |
| `npkg list` / `ls` | Compact `NAME VERSION ATTRIBUTE` table (when `jq` is present) |
| `npkg remove <pkg ...>` / `rm` / `uninstall` / `delete` | Remove profile elements |
| `npkg remove` | Open the removal picker |
| `npkg outdated` / `check` / `diff` | Compare installed and evaluated outputs |
| `npkg refresh` | Rebuild the nixpkgs attribute cache |
| `npkg upgrade [pkg ...]` / `up` / `update` | Upgrade all or selected elements |
| `npkg help` | Show help |

- **Argument expansion & passthrough:** Bare `add` names expand to `nixpkgs#<name>`, while flake refs and paths pass through. If any `add` argument starts with `-`, all arguments pass straight to `nix profile add` (so write full installables like `nixpkgs#bat` alongside `--priority` or `--file`).
- **Helper `--help`:** `refresh`, `outdated`/`check`/`diff`, and `find`/`pick`/`fzf` handle `-h`/`--help` before touching Nix or caches. `refresh` and `outdated` take no operands; `find` accepts `--` to search for literal `-h`/`--help`. Native passthrough subcommands forward flags directly to `nix`.
- **`npkg list`:** Bare `npkg list` prints a compact table when `jq` is installed and the profile JSON decodes cleanly; any argument (`npkg list --profile ...`), missing `jq`, or decode error falls back to native `nix profile list`.

### Picker cache and dependencies

`npkg refresh` and `npkg outdated` require `jq`. Interactive `add`, `find`, and `remove` also require a terminal and supported `fzf`.

- The attribute index lives in `${XDG_CACHE_HOME:-$HOME/.cache}/npkg/` (falling back to `$HOME/.cache` if `XDG_CACHE_HOME` is relative) and auto-refreshes after 24 hours when using the `add` or `find` picker (`remove` reads installed profile JSON directly).
- Refreshes publish atomically via temporary files. If a refresh fails (e.g., offline), the `add` and `find` pickers warn and fall back to the existing cache, failing only if none exists.
- Tab completion reads any existing cache offline and never triggers Nix. Multi-select pickers use Tab to mark packages and show a live selection count in the footer.

### Outdated semantics

`npkg outdated` checks every active profile element (including custom flakes; explicitly inactive elements are excluded) by comparing its installed store-path set against the currently evaluated output set:

| State | Meaning |
|---|---|
| `current` | Installed and evaluated output sets match |
| `change available` | Output sets differ (upgrade, downgrade, rebuild, or input change) |
| `unknown` | Profile data or evaluation is incomplete |

- Display versions are informational only and never determine drift. Pinned flake references remain `current` because `npkg upgrade` cannot advance a pin; reinstall from an unlocked ref to unpin.
- Active store-path-only or unevaluable entries report `unknown` (returning nonzero and a partial summary). Malformed profile JSON is an error.
- Evaluations run with up to 8 parallel workers while keeping plain results in profile order. Rich output shows changed and unknown rows first (trimming only `current` rows on short terminals with a `+N current not shown` note).
- Captured queries run in isolated `setsid` sessions verified via Linux `/proc` so `INT` (`130`), `TERM` (`143`), and `HUP` (`129`) cleanly stop owned evaluation workers and remove temporary files without touching unrelated background jobs. Shared Nix daemon processes and deliberately detached children stay outside that boundary.
