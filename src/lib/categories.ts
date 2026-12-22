import type { LucideIcon } from "lucide-react";
import {
  ActivityIcon,
  AsteriskIcon,
  CompassIcon,
  EyeIcon,
  GitBranchIcon,
  HistoryIcon,
  ListFilterIcon,
  PackageIcon,
  SearchIcon,
  ShieldCheckIcon,
  SnowflakeIcon,
  TagIcon,
  TerminalIcon,
  WifiIcon,
  WorkflowIcon,
  WrenchIcon,
} from "lucide-react";

/**
 * Canonical category taxonomy — single source of truth for:
 *  - Zod enum validation
 *  - CSS variable mapping (tokens.css)
 *  - UI labels / icons / badge styles
 *  - Extraction (scripts/extract.mjs mirrors this list; keep in sync)
 */
export const categoryOrder = [
  "navigation",
  "git",
  "search",
  "utility",
  "packages",
  "pipe",
  "globbing",
  "history",
  "fzf",
  "nix",
  "shell",
  "network",
  "process",
  "safety",
  "viewing",
  // legacy aliases still present in committed commands.json — keep until migration
  "security",
  "files",
  "system",
  "meta",
] as const;

export type Category = (typeof categoryOrder)[number];

export const categoryLabels: Record<string, string> = {
  navigation: "Navigation",
  git: "Git",
  search: "Search",
  utility: "Utility",
  packages: "Packages",
  pipe: "Pipe aliases",
  globbing: "Globbing",
  history: "History",
  fzf: "FZF & Zoxide",
  nix: "Nix",
  shell: "Shell behavior",
  network: "Network",
  process: "Process",
  safety: "Safety",
  viewing: "Viewing",
  files: "Files",
  system: "System",
  security: "Security",
  meta: "Meta",
};

export const categoryStyles: Record<string, string> = {
  navigation: "text-category-navigation",
  git: "text-category-git",
  search: "text-category-search",
  utility: "text-category-utility",
  packages: "text-category-packages",
  pipe: "text-category-pipe",
  globbing: "text-category-globbing",
  history: "text-category-history",
  fzf: "text-category-fzf",
  nix: "text-category-nix",
  shell: "text-category-shell",
  network: "text-category-network",
  process: "text-category-process",
  safety: "text-category-safety",
  viewing: "text-category-viewing",
  files: "text-category-viewing",
  system: "text-category-network",
  // Red is only for a danger. Most of the security commands do not change anything.
  security: "text-category-utility",
  meta: "text-category-pipe",
};

export const categoryIcons: Record<string, LucideIcon> = {
  all: TagIcon,
  navigation: CompassIcon,
  git: GitBranchIcon,
  search: SearchIcon,
  utility: WrenchIcon,
  packages: PackageIcon,
  pipe: WorkflowIcon,
  globbing: AsteriskIcon,
  history: HistoryIcon,
  fzf: ListFilterIcon,
  nix: SnowflakeIcon,
  shell: TerminalIcon,
  network: WifiIcon,
  process: ActivityIcon,
  safety: ShieldCheckIcon,
  viewing: EyeIcon,
  files: EyeIcon,
  system: TerminalIcon,
  security: ShieldCheckIcon,
  meta: WorkflowIcon,
};

/**
 * CSS token name for each category (--category-*), derived from categoryStyles
 * so aliases (security→utility, files→viewing, system→network, meta→pipe)
 * always stay in lockstep with the styles they reuse.
 */
export const categoryTokens: Readonly<Record<string, string>> = Object.fromEntries(
  categoryOrder.map((category) => [
    category,
    /text-category-(\w+)/.exec(categoryStyles[category])?.[1] ?? category,
  ]),
);
