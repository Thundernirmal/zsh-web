---
title: "Credentials"
description: "Store and load shell credentials with cgm."
---

## Credential manager: cgm

`cgm` is defined only when `secret-tool` is present at startup. It stores single-line values in Linux Secret Service and exports them into the current shell only on request.

### Commands

| Command | Behavior |
|---|---|
| `cgm set <name>` | Prompt invisibly and store or replace a credential |
| `cgm list` | List saved names without retrieving values |
| `cgm status` | Show saved names and whether each is exported in this shell |
| `cgm check` | Ping Secret Service without retrieving values |
| `cgm env <name ...>` | Load selected credentials into this shell |
| `cgm env --all` | Load every catalogued credential into this shell |
| `cgm unset <name ...>` | Unset variables in this shell only |
| `cgm delete <name ...>` | Delete stored values and unset local copies |
| `cgm help` | Show concise command help |

Names must match `[A-Z_][A-Z0-9_]*`. Exporting accepts only ordinary scalar parameters and rejects special, read-only, non-scalar, or formatted parameters (so `PATH` cannot be overwritten). `unset`/`delete` also protect special, read-only, and non-scalar parameters.

### Storage and secrecy

- Values go to `secret-tool` via hidden input, never command arguments, with no plaintext fallback.
- A name is added to the catalogue only after `secret-tool` succeeds, so an interrupted `cgm set` leaves no stale entry.
- Sourcing `62-cgm.zsh`, running `cgm list`/`status`/`check`/`help`, and Tab completion never retrieve or display secret values.
- The name-only catalogue lives in `${XDG_DATA_HOME:-$HOME/.local/share}/cgm/entries/` (mode `0700` dirs, `0600` empty markers; relative `XDG_DATA_HOME` falls back to `$HOME/.local/share`).
- `cgm env` disables inherited Zsh `xtrace` locally and restores it afterward. `cgm env --all` retrieves and validates every value before exporting any.
- `cgm status` inspects shell parameter metadata only (it does not compare values with Secret Service). `cgm check` uses `gdbus` `Peer.Ping` to verify service reachability without unlocking or querying items.

### Shell scope

Loaded variables affect only the current shell and child processes started afterward—never other terminals, parent shells, or already-running processes. `cgm env`, `cgm unset`, and `cgm delete` reject pipelines, command substitutions, and subshells. If a stored credential is deleted but its shell variable cannot be unset, `cgm delete` reports the retained variable and returns nonzero.
