---
title: "Themes and Terminal Output"
description: "Choose colors, glyphs, and finder layouts."
---

## Terminal output modes

A command uses rich output only when all five conditions are true:

- Standard output is a terminal.
- `TERM` is set and is not `dumb`.
- The locale is UTF-8.
- The terminal has a minimum width of 60 columns.
- `NO_COLOR` is not set.

If one condition is false, the command uses plain output. Plain output is always the same for the same data. Rich output is for people. In a script, use a pipe, set `NO_COLOR=1`, or use `--plain` with a command that supports it.

In rich output, a table cell that is wider than its column has `...` in the middle. A row with `label: value` continues on the next line between two words, after a `│` character. Plain output keeps each row on one line.

| Setting | Default | Effect |
|---|---|---|
| `ZSH_UI_THEME` | `terminal` | Palette of the rich output: `terminal`, `catppuccin-mocha`, `catppuccin-latte`, `nord`, `gruvbox-dark` or `custom` |
| `ZSH_FZF_THEME` | *(empty)* | Palette of the pickers. If it is empty, the pickers use `ZSH_UI_THEME`. Set a built-in name or `custom` to use a different palette. |
| `ZSH_FZF_LAYOUT` | `compact` | Size of the picker frame: `compact`, `roomy` or `minimal` |
| `ZSH_FZF_EXTRA_OPTS` | *(empty)* | More fzf options. They come after the managed defaults and the inherited `FZF_DEFAULT_OPTS`. |
| `ZSH_UI_GLYPHS` | `auto` | Type of symbols: `auto`, `nerd`, `unicode` or `ascii` |
| `ZSH_UI_CUSTOM_COLORS` | *(not set)* | Associative array with all 15 semantic roles for `custom` |
| `NO_COLOR` | *(not set)* | Sets plain output and fzf without color. The pickers continue to operate. |
| `NO_NERD_FONT` | *(not set)* | Replaces Nerd Font glyphs with usual Unicode symbols. It does not change the color. |
| `zhelp --plain` | — | Sets plain output for `zhelp` |

Set the theme variables before the line that sources `init.zsh`. If a name or a custom palette is not valid, the configuration uses `terminal`. It does not run the input as code.

### Built-ins, color depth, and glyphs

| Theme | Type | Notes |
|---|---|---|
| `terminal` | Colors of the terminal | Default. It uses the foreground and background of the terminal and the named ANSI colors. |
| `catppuccin-mocha` | Dark | From [Catppuccin](https://catppuccin.com/palette/) |
| `catppuccin-latte` | Light | You must select this light theme. The configuration does not try to find the brightness of the terminal background. |
| `nord` | Dark | Cool palette with low saturation, from [Nord](https://github.com/nordtheme/nord) |
| `gruvbox-dark` | Dark | Warm palette with more contrast, from [Gruvbox](https://github.com/morhetz/gruvbox) |

The configuration selects the color depth without a terminal query or a subprocess:

- Truecolor, if `COLORTERM` is `truecolor` or `24bit`
- 256 colors, if `TERM` contains `256color`
- ANSI colors in all other conditions

The selection of glyphs does not depend on the color:

| Mode | Behavior |
|---|---|
| `auto` | Nerd Font icons in UTF-8 locales. Usual Unicode if `NO_NERD_FONT=1`. ASCII in all other locales. |
| `nerd` | Nerd Font icons and Unicode lines. If `NO_NERD_FONT=1`, it also changes to Unicode. |
| `unicode` | Usual Unicode only, without private-use glyphs |
| `ascii` | ASCII symbols only |

Use `ztheme current` to see the selected type of glyphs and some example symbols. The status and the selection always have text or a symbol. They do not use only color.

### Custom palette contract

Define all 15 semantic roles before the line that sources `init.zsh`. Each value has six hexadecimal digits, without `#`:

```zsh
typeset -gA ZSH_UI_CUSTOM_COLORS=(
  base 1e1e2e
  surface 313244
  selected 45475a
  border 6c7086
  gutter 1e1e2e
  text cdd6f4
  muted a6adc8
  accent cba6f7
  query a6e3a1
  match f38ba8
  focus f5e0dc
  info 89b4fa
  success a6e3a1
  warning f9e2af
  danger f38ba8
)
typeset -g ZSH_UI_THEME=custom
typeset -g ZSH_FZF_THEME=''
```

The configuration accepts the full palette or none of it. If a key is missing, unknown or not valid, startup uses `terminal`. The values are only data. The configuration does not run them, and it does not load a palette from a disk or a network.

### Finder layout and option precedence

| Layout | Height and padding | Preview with 100 columns or more | Preview with less than 100 columns |
|---|---|---|---|
| `compact` | `60%`, padding `0,1` | right `50%` | below `40%` |
| `roomy` | `80%`, padding `1,2` | right `55%` | below `45%` |
| `minimal` | `45%`, padding `0,1` | right `45%` | below `35%` |

Each layout has one round outer frame. The name of the picker is in the top border. A `Search` line is below the input, and a second line is above the footer.

The height is a percentage of the terminal. The terminal size and the minimum height of fzf set its limits. If the terminal has less than approximately 12 rows, make the window larger or hide the preview with Ctrl+P. When you change the terminal size, the preview moves to the correct position.

The picker uses the fzf options in this sequence. A later option has priority:

1. The frame and the semantic palette of this configuration
2. The inherited `FZF_DEFAULT_OPTS`
3. `ZSH_FZF_EXTRA_OPTS`
4. The arguments of the widget, completion, zoxide or picker, and their inherited options
5. `--no-color`, if `NO_COLOR` is set

The configuration records the inherited options one time only. Thus the managed options do not occur two times when you source the files again or start a nested shell. `ztheme current` tells you if external fzf options are active.

### Theme discovery and session switching

`ztheme` shows and changes themes. It uses only Zsh code:

```zsh
ztheme list                 # show the built-in themes, the active theme and the default
ztheme current              # show the theme, layout, glyphs, color depth and option layers
ztheme show nord            # show the value of each role, with color samples in rich output
ztheme use nord             # use a theme for output and new pickers in this session
ztheme reset                # use the terminal defaults and clear ZSH_FZF_THEME
ztheme export nord          # print the assignments for ~/.zshrc; does not edit a file
```

- `use` and `reset` change only the current session and the pickers that you open later. `use` keeps your value of `ZSH_FZF_THEME`. `reset` clears it.
- If a name or palette is not valid, or if the update of the fzf options fails, the exit status is not zero. The active theme does not change.
- To keep a theme, run `ztheme export <name>`. Paste the output in `~/.zshrc`, above `source "$HOME/.config/zsh/init.zsh"`. For `custom`, the output contains the full `ZSH_UI_CUSTOM_COLORS` array.

`dusage`, `bigfiles`, `path`, `ports` and the package search tables show text from the file system or the environment. These commands first replace each control byte with a visible code, such as `\n`, `\t`, `\e` or `\x7f`. Printable Unicode does not change.
