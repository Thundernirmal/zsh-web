import type { ComponentProps } from 'react';

/** A link to a different site: it opens a new tab, shows an arrow and tells screen readers about the tab. */
export function ExternalLink({ children, ...props }: ComponentProps<'a'>) {
  return (
    <a target="_blank" rel="noopener noreferrer" {...props}>
      {children}
      {/* Lucide's ArrowUpRight, flattened to one path. */}
      <svg className="external-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 7h10v10M7 17 17 7" /></svg>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
