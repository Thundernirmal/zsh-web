import type { ShellCommand } from '@/lib/shell-docs';

/**
 * What each command changes, from its implementation in the shell repository: the result
 * first, then the safe option if there is one. Text between backticks is code. A test fails
 * if a command that is not read-only has no text here.
 */
const cautions: Readonly<Record<string, string>> = {
  cgm: '`set` stores a credential, and `delete` removes one, also from this shell. Both ask before they replace or delete a value. `env` and `unset` change the variables of this shell. The other subcommands change no credential.',
  extract: 'For an archive such as `.tar.gz`, `tar` replaces files that have the same name and does not ask. Other archive tools can ask you first. To prevent this, use `--destination` with an empty directory. `extract` also removes a `.gz`, `.bz2`, `.xz`, `.lzma` or `.Z` input after a successful extraction. Use `--keep` to keep that input. Archives such as `.tar.gz` and `.zip` always stay.',
  fbr: 'Checks out the selected branch, or goes to the worktree that contains it. For a remote branch that has no local branch, it makes one. To change nothing, press Esc.',
  fkill: 'Sends a signal to each process that you select. It asks for a confirmation only before SIGKILL, or if you select more than one process. Use SIGKILL (9) only if the default SIGTERM fails.',
  gpr: 'Gets the remote commits and puts your local commits on top of them. This can give your local commits new IDs. If there is a conflict, `git rebase --abort` restores your branch.',
  gun: 'Removes the last commit from the current branch. Its changes stay staged, and your files do not change. If the commit is already on a remote, use `git revert HEAD` and not `gun`.',
  mkcd: 'Makes the directory and all missing parent directories. Then it changes the current directory of this shell.',
  npkg: '`add` and `find` install packages, `remove` removes them, and `upgrade` replaces them. With no names, `upgrade` upgrades all packages. The other subcommands do not change the profile. `nix --extra-experimental-features nix-command profile rollback` restores the previous profile.',
  'npkg-remove': 'Removes the packages from the Nix profile without a confirmation. With no names, it opens a picker first. `nix --extra-experimental-features nix-command profile rollback` restores the previous profile.',
  upkg: '`upgrade` installs updates. `clean` removes unused packages and caches. The other subcommands do not change packages. Add `--dry-run` to see the changes first.',
  zwork: '`save` adds the current directory to `workspaces.local.conf`. `run` runs your command in the workspace, so that command can change files. `go` and `--pick` change the current directory. The other subcommands change nothing.',
  // Commands that change only this shell session.
  'cgm-env': 'Exports the credentials to this shell and to the processes that it starts later. To remove a credential from this shell, run `cgm unset` with its name, for example `cgm unset OPENAI_API_KEY`.',
  ztheme: '`use` and `reset` change the theme of this shell session only. The other subcommands change nothing.',
};

export function commandCaution(command: Pick<ShellCommand, 'name' | 'mutation' | 'category'>) {
  if (!command.mutation || command.mutation === 'read') return undefined;
  return cautions[command.name]
    ?? (command.mutation === 'session' && command.category === 'navigation' ? 'Changes the current directory of this shell.' : undefined);
}
