# Repository instructions

## Procedure

- Use the Node.js and npm versions in `README.md` and `package.json#engines`. CI gets the Node.js version from `.nvmrc`.
- Install the exact versions of the lockfile with `npm ci`.
- Some hosts set `npm_config_allow_scripts`. If so, unset it and `NPM_CONFIG_ALLOW_SCRIPTS` for the install and audit commands. `package.json` contains the approved install scripts.
- Run `npm run verify` before you give your changes to a person.
- Run `npm run sync` only for a new release of the shell repository or for a change of the extractor. The site documents only a release. This is the only project command that writes `src/data/` and `src/content/docs/docs/`.
- `npm run dev`, `npm run check` and `npm run build` use the data in the repository. They must not change a file that Git tracks.

## Architecture

- This is a static Astro site with React islands. `src/layouts/Layout.astro` contains the header, the footer, the skip link and the only `<main>` landmark of each page.
- The files in `src/pages/` import the data and give it to the islands as plain records:
  - `SearchCommands.tsx` has the search of the commands, the type and category filters, the open row, the highlights and the URL state.
  - `TipsExplorer.tsx` has the search of the tips, the category filter, the "Show more" button, the highlights and the URL state.
  - `TipRoulette.astro` shows a random tip when the user asks for it.
- `src/lib/shell-docs.ts` contains the types of the extracted data and the functions for labels. Make sure that it agrees with `scripts/extract.mjs` and the two JSON files.
- Use Astro for static content. Add React only if the browser must keep a state or react to the user.

## Extractor

- `scripts/extract.mjs` reads the clone in `ZSH_CONFIG_DIR`. Set it to a clean clone of the latest shell release tag. Without it, the script reads `~/.config/zsh`, which can contain commits that are not in a release.
- The script makes the command records from `lib/command-registry.zsh`. It compares each entry with `GUIDE.md` and with the code of the command. It gets the tips from `lib/tips-catalogue.zsh`.
- `npm run sync:check` does the same work in memory. It fails if a command, a tip, the source metadata or a file of the Guide is different.
- The two sync commands stop if a source file is missing. The build of the site does not use the extractor.

## User interface

- Write all text that a user can read in ASD-STE100. Refer to `docs/style/ste100.md`.
- Use the shadcn components in the repository and the tokens in `src/styles/tokens.css`. `global.css` has the shared base styles and imports one file for each page area, for example `prose.css` for Markdown.
- Keep the URL parameters. The commands use `q`, `type`, `cat` and `command`. The tips use `q` and `cat`.
- Do not put a page landmark in the `<main>` element of the layout.
- Keep the keyboard focus visible and give each control a label. Use tabular numbers for counts, and align them with the text. Put `translate="no"` on commands, options and file names. Obey the reduced-motion preference.
- Put an example with the feature that it shows. Do not show an example that only repeats a command or a syntax line.
