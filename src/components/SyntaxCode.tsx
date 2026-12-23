import { Fragment, type ReactNode } from 'react';
import { highlightText } from '@/components/HighlightText';

interface SyntaxCodeProps {
  code: string;
  query?: string;
  className?: string;
}

// Tokens wrap as whole units: an inline-block moves `--only=apt,nix` to the
// next line instead of breaking after its hyphens. max-w-full still lets a
// token wider than the column wrap internally. Comments keep word wrapping.
const atom = 'inline-block max-w-full';

// Quotes and brackets hold their spaces, so `[pkg ...]` is one argument. Brackets can
// contain one more level, as in `[list|--pick [query ...]]`.
const tokenPattern = /\s+|(?:"[^"]*"|'[^']*'|\[(?:[^[\]]|\[[^\]]*\])*\]|<[\w.-][^<>]*>|\S)+/g;

function tokenize(line: string): string[] {
  // A comment starts at a word. The `#` in `nixpkgs#bat` is part of the word.
  const comment = line.search(/(?:^|\s)#/);
  if (comment < 0) return line.match(tokenPattern) ?? [];
  const start = line.indexOf('#', comment);
  return [...(line.slice(0, start).match(tokenPattern) ?? []), line.slice(start)];
}

function renderToken(token: string, key: number, isFirst: boolean, query: string): ReactNode {
  const content = query ? highlightText(token, query) : token;

  // Comment
  if (token.startsWith('#')) {
    return (
      <span key={key} className="text-muted-foreground/80 italic">
        {content}
      </span>
    );
  }
  // Options (-v, --keep, -la)
  if (token.startsWith('-') && token.length > 1) {
    return (
      <span key={key} className={`${atom} text-category-git`}>
        {content}
      </span>
    );
  }
  // Placeholders / Parameter templates (<pattern>, [path], <list|use>)
  if (/^[<[].+[>\]]$/.test(token)) {
    // A group that is wider than a phone wraps between its words, not after its hyphens.
    const long = token.length > 30 && token.includes(' ');
    return (
      <span key={key} className={`${long ? '' : `${atom} `}text-category-utility`}>
        {long
          ? token.split(' ').map((word, index) => (
              <Fragment key={index}>{index > 0 && ' '}<span className={atom}>{highlightText(word, query)}</span></Fragment>
            ))
          : content}
      </span>
    );
  }
  // Operators (|, &&, ||, >, >>)
  if (/^(\|{1,2}|&&|>+|\|)$/.test(token)) {
    return (
      <span key={key} className={`${atom} text-category-pipe font-bold`}>
        {content}
      </span>
    );
  }
  // Quoted strings
  if (/^["'].*["']$/.test(token)) {
    return (
      <span key={key} className={`${atom} text-category-search`}>
        {content}
      </span>
    );
  }
  // Primary command name
  if (isFirst) {
    return (
      <span key={key} className={`${atom} text-foreground font-semibold`}>
        {content}
      </span>
    );
  }

  return <span key={key} className={atom}>{content}</span>;
}

export function SyntaxCode({ code, query = '', className }: SyntaxCodeProps) {
  // If multiline or complex, split by lines and tokens
  const lines = code.split('\n');

  return (
    <code translate="no" className={className}>
      {lines.map((line, lineIndex) => {
        let firstTokenEncountered = false;

        return (
          <span key={lineIndex} className="block last:inline">
            {tokenize(line).map((token, index) => {
              if (/^\s+$/.test(token)) {
                return token;
              }
              const isFirst = !firstTokenEncountered && !token.startsWith('#');
              if (isFirst) firstTokenEncountered = true;
              return renderToken(token, index, isFirst, query);
            })}
            {lineIndex < lines.length - 1 && '\n'}
          </span>
        );
      })}
    </code>
  );
}
