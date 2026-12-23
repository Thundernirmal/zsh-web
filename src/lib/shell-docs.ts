import type { z } from 'zod';
import type { shellCommandSchema, shellTipSchema } from '@/lib/content-schemas';

export type ShellCommand = z.infer<typeof shellCommandSchema>;
export type ShellTip = z.infer<typeof shellTipSchema>;

export function formatLabel(value: string) {
  return value
    .replace(/_/g, ' ')
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** The name of each command type, as the page shows it. */
export const typeLabels: Record<ShellCommand['type'], [one: string, many: string]> = {
  alias: ['Alias', 'Aliases'],
  global_alias: ['Global alias', 'Global aliases'],
  function: ['Function', 'Functions'],
  action: ['Subcommand', 'Subcommands'],
};

export function commandHref(command: Pick<ShellCommand, 'id'>) {
  return `/commands/${command.id.replace(/^command-/, '')}/`;
}

/**
 * The name that a user can type. An action has an ID such as `cgm-check`, which
 * is not a command, so its label is the start of its usage: `cgm check`.
 */
export function commandLabel(command: Pick<ShellCommand, 'name' | 'type' | 'usage'>) {
  if (command.type !== 'action') return command.name;
  return command.usage?.match(/^[a-z][\w-]*(?: [a-z][\w-]*)*(?= |$)/)?.[0] ?? command.name;
}

/**
 * The source badge for a tip, or undefined when it would only repeat the
 * category label (e.g. "Git" beside "Git") or the command the tip links to.
 */
export function tipSourceLabel(
  tip: Pick<ShellTip, 'source' | 'commandName'>,
  categoryLabel: string,
): string | undefined {
  if (!tip.source) return undefined;
  const source = tip.source.toLowerCase();
  if (categoryLabel.toLowerCase().includes(source) || tip.commandName?.toLowerCase() === source) return undefined;
  return formatLabel(tip.source);
}
