// Inline code is an inline-block (global.css), and a line can start after it. This plugin keeps
// the punctuation after the code on the same line. Put it after commandLinksPlugin, which can add
// a link around the code.
const PUNCTUATION = /^[.,;:!?)]+/;

export const codePunctuationPlugin = {
  name: 'code-punctuation',
  element: {
    filter: ['code', 'a'],
    visit(node, ctx) {
      const parent = ctx.parent(node);
      if (parent.type !== 'element' || parent.tagName === 'pre') return;
      // A link counts only if it ends with code.
      if (node.tagName === 'a' && node.children.at(-1)?.tagName !== 'code') return;
      const next = parent.children[ctx.indexOf(node) + 1];
      const mark = next?.type === 'text' && next.value.match(PUNCTUATION)?.[0];
      if (!mark) return;
      ctx.setProperty(next, 'value', next.value.slice(mark.length));
      ctx.wrapNode(node, {
        type: 'element', tagName: 'span', properties: { className: ['code-end'] },
        children: [{ type: 'text', value: mark }],
      });
    },
  },
};
