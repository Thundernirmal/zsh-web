// Gives a link to a different site in the Guide the same behavior as ExternalLink.tsx: a new tab, an arrow
// and hidden text for screen readers. The generated Markdown does not change.
const el = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });

export const externalLinksPlugin = {
  name: 'external-links',
  element: {
    filter: ['a'],
    visit(node, ctx) {
      if (!/^https?:/.test(node.properties?.href ?? '')) return;
      ctx.setProperty(node, 'target', '_blank');
      ctx.setProperty(node, 'rel', 'noopener noreferrer');
      ctx.appendChild(node, el('svg', {
        className: ['external-mark'], viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', ariaHidden: 'true',
      }, [el('path', { d: 'M7 7h10v10M7 17 17 7' })]));
      ctx.appendChild(node, el('span', { className: ['sr-only'] }, [{ type: 'text', value: ' (opens in a new tab)' }]));
    },
  },
};
