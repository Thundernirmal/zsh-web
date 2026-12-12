---
title: "Themes and Terminal Output"
description: "Choose colors, glyphs, and finder layouts."
---

## Terminal output modes

Dashboards use the rich themed renderer only when all five conditions hold:

- stdout is a terminal
- `TERM` is set and not `dumb`
- locale is UTF-8
- terminal width is at least 60 columns
- `NO_COLOR` is unset

Otherwise output falls back to deterministic plain text. Rich output is for humans—pipe a command, set `NO_COLOR=1`, or pass `--plain` (where supported) when scripting.

In rich output, table cells that exceed their column width are shortened in the middle with `...`, while `label: value` panel rows wrap at word boundaries with a `│` continuation gutter. Plain output keeps rows on single lines.

| Setting | Default | Effect |
|---|---|---|
| `ZSH_UI_THEME` | `terminal` | Dashboard palette (`terminal`, `catppuccin-mocha`, `catppuccin-latte`, `nord`, `gruvbox-dark`, or `custom`) |
| `ZSH_FZF_THEME` | *(empty)* | Inherits `ZSH_UI_THEME`, or set a built-in name / `custom` to theme fzf separately |
| `ZSH_FZF_LAYOUT` | `compact` | Finder frame size: `compact`, `roomy`, or `minimal` |
| `ZSH_FZF_EXTRA_OPTS` | *(empty)* | Extra fzf options appended after managed defaults and inherited `FZF_DEFAULT_OPTS` |
| `ZSH_UI_GLYPHS` | `auto` | Symbol tier: `auto`, `nerd`, `unicode`, or `ascii` |
| `ZSH_UI_CUSTOM_COLORS` | *(unset)* | Associative array of all 15 semantic roles for `custom` |
| `NO_COLOR` | *(unset)* | Forces plain dashboards and no-color fzf without disabling fuzzy interaction |
| `NO_NERD_FONT` | *(unset)* | Downgrades Nerd Font glyphs to ordinary Unicode without affecting color |
| `zhelp --plain` | — | Forces plain output for `zhelp` |

Set theme variables before sourcing `init.zsh`. Invalid names or malformed custom palettes fall back to `terminal` safely without evaluating input.

### Built-ins, color depth, and glyphs

| Theme | Intent | Notes |
|---|---|---|
| `terminal` | Terminal-owned | Default; uses terminal foreground/background and named ANSI accents |
| `catppuccin-mocha` | Dark | Adapted from [Catppuccin](https://catppuccin.com/palette/) |
| `catppuccin-latte` | Light | Explicit light theme; terminal background brightness is never guessed |
| `nord` | Dark | Muted cool palette adapted from [Nord](https://github.com/nordtheme/nord) |
| `gruvbox-dark` | Dark | Warm, higher-contrast palette adapted from [Gruvbox](https://github.com/morhetz/gruvbox) |

Color depth is chosen without terminal queries or subprocesses: truecolor when `COLORTERM` is `truecolor` or `24bit`, 256-color when `TERM` contains `256color`, and ANSI otherwise.

Glyph selection is independent of color:

| Mode | Behavior |
|---|---|
| `auto` | Nerd Font icons in UTF-8 locales; ordinary Unicode if `NO_NERD_FONT=1`; ASCII outside UTF-8 |
| `nerd` | Nerd Font icons plus Unicode structure symbols (still downgraded to Unicode if `NO_NERD_FONT=1`) |
| `unicode` | Ordinary Unicode only, no private-use glyphs |
| `ascii` | ASCII symbols only |

Use `ztheme current` to inspect the resolved glyph tier and sample symbols. Status and selection states always keep text or symbol cues rather than relying on color alone.

### Custom palette contract

Define all 15 semantic roles as six-digit hex values (without `#`) before sourcing `init.zsh`:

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

Validation is atomic: missing, extra, or malformed keys cause startup to fall back to `terminal`. Values are treated strictly as data (never evaluated or loaded from disk/network).

### Finder layout and option precedence

| Layout | Height & padding | Preview at 100+ cols | Preview below 100 cols |
|---|---|---|---|
| `compact` | `60%`, padding `0,1` | right `50%` | down `40%` |
| `roomy` | `80%`, padding `1,2` | right `55%` | down `45%` |
| `minimal` | `45%`, padding `0,1` | right `45%` | down `35%` |

Every layout uses a single rounded outer frame with a picker label in the top border, a `Search` divider under the input, and a footer divider at the bottom. Heights are percentage requests capped by terminal size and fzf's minimum height; on very short terminals (under ~12 rows), enlarge the window or hide previews with Ctrl+P. Previews open below the list below 100 columns and on the right from 100 columns upward, and adapt on terminal resize.

fzf options layer in this order (later wins):

1. Repository-managed chrome and semantic palette
2. Captured inherited `FZF_DEFAULT_OPTS`
3. `ZSH_FZF_EXTRA_OPTS`
4. Widget, completion, zoxide, or picker-specific arguments (plus their captured inherited options)
5. Final `--no-color` when `NO_COLOR` is set

Inherited options are captured once without duplicating managed flags across re-sourcing or nested shells. `ztheme current` reports whether an external fzf option layer is active.

### Theme discovery and session switching

`ztheme` inspects or switches themes in pure Zsh:

```zsh
ztheme list                 # list built-ins and mark active/default themes
ztheme current              # show active theme, layout, glyphs, depth, and option layers
ztheme show nord            # display role values (with color swatches in rich terminals)
ztheme use nord             # switch dashboards and future fzf launches for this session
ztheme reset                # restore terminal defaults and clear ZSH_FZF_THEME override
ztheme export nord          # print ~/.zshrc assignments (never edits files)
```

- `use` and `reset` apply only to the current session and future picker launches. `use` preserves an explicit `ZSH_FZF_THEME` override; `reset` clears it.
- Invalid names, invalid custom palettes, or failed option refreshes return nonzero without altering the active theme.
- To persist a choice, paste `ztheme export <name>` above `source "$HOME/.config/zsh/init.zsh"` in `~/.zshrc`. Exporting `custom` prints the full `ZSH_UI_CUSTOM_COLORS` array.

Filesystem- and environment-derived labels in `dusage`, `bigfiles`, `path`, `ports`, and package search tables are sanitized before measuring or printing—control bytes become visible escapes (`\n`, `\t`, `\e`, `\x7f`, etc.) while printable Unicode is preserved.
