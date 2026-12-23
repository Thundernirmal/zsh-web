---
title: "Credentials"
description: "Store credentials, and load them into a shell with cgm."
---

## Credential manager: cgm

`cgm` is defined only when `secret-tool` is installed at startup. It stores values of one line in Linux Secret Service. It exports a value into the current shell only when you ask for it.

### Commands

| Command | Behavior |
|---|---|
| `cgm set <name>` | Ask for a value and store or replace the credential. The input is not visible. |
| `cgm list` | Show the saved names. It does not read the values. |
| `cgm status` | Show the saved names, and if each name is exported in this shell |
| `cgm check` | Ping Secret Service. It does not read the values. |
| `cgm env <name ...>` | Load the selected credentials into this shell |
| `cgm env --all` | Load all credentials in the catalogue into this shell |
| `cgm unset <name ...>` | Remove the variables from this shell only |
| `cgm delete <name ...>` | Delete the stored values and remove the variables from this shell |
| `cgm help` | Show a short help text |

- A name must agree with `[A-Z_][A-Z0-9_]*`. Use the name that your tools read, for example `OPENAI_API_KEY`.
- `cgm env` accepts only usual scalar parameters. It does not accept special, read-only, non-scalar or formatted parameters. Thus it cannot replace `PATH`.
- `unset` and `delete` also do not change special, read-only or non-scalar parameters.

### Storage and secrecy

- `secret-tool` gets each value through hidden input, not through command arguments. `cgm` does not store a value as plain text.
- `cgm` adds a name to the catalogue only after `secret-tool` is successful. Thus an interrupted `cgm set` does not add an incorrect entry.
- These actions do not read or show the values: the startup of `62-cgm.zsh`, `cgm list`, `cgm status`, `cgm check`, `cgm help` and Tab completion.
- The catalogue contains only names. It is in `${XDG_DATA_HOME:-$HOME/.local/share}/cgm/entries/`. The directories have the mode `0700`. The empty files have the mode `0600`. If `XDG_DATA_HOME` is a relative path, `cgm` uses `$HOME/.local/share`.
- `cgm env` stops the Zsh `xtrace` option while it operates, and then restores it. `cgm env --all` reads and validates all values before it exports the first value.
- `cgm status` reads only the metadata of the shell parameters. It does not compare the values with Secret Service.
- `cgm check` uses `gdbus` and `Peer.Ping` to make sure that the service responds. It does not unlock or search the service.

### Shell scope

A loaded variable is available only in the current shell and in child processes that start later. It is not available in other terminals, in parent shells or in processes that already run.

`cgm env`, `cgm unset` and `cgm delete` do not operate in a pipeline, a command substitution or a subshell.

It is possible that `cgm delete` deletes a stored credential but cannot remove the shell variable. Then it shows the name of that variable, and the exit status is not zero.
