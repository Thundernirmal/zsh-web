import { useState, useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { CheckIcon, CopyIcon, LinkIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { copyText } from '@/lib/copy';

interface CopyButtonProps {
  text: string;
  className?: string;
  variant?: 'ghost' | 'outline' | 'secondary';
  size?: 'xs' | 'sm' | 'icon' | 'default';
  label?: string;
  icon?: 'copy' | 'link';
}

export function CopyButton({
  text,
  className,
  variant = 'ghost',
  size = 'xs',
  label = 'Copy to clipboard',
  icon = 'copy',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const request = useRef(0);
  useEffect(() => () => {
    clearTimeout(timer.current);
    request.current += 1;
  }, []);

  const handleCopy = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      clearTimeout(timer.current);
      const current = ++request.current;
      setCopied(false);
      // A blocked clipboard opens the manual-copy dialog instead, unless a newer click or
      // unmounting (collapse, filter, navigation) has made this request stale.
      const isCurrent = () => current === request.current;
      if (!(await copyText(text, icon === 'link' ? 'link' : 'text', event.currentTarget, isCurrent)) || !isCurrent()) return;
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), 1600);
    },
    [text, icon],
  );

  const IconComponent = copied ? CheckIcon : icon === 'link' ? LinkIcon : CopyIcon;

  return (
    <span data-copy-control className="inline-flex max-w-full shrink-0 flex-col items-end gap-1">
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleCopy}
      aria-label={copied ? 'Copied to clipboard' : label}
      title={copied ? 'Copied!' : label}
      className={cn(
        'relative inline-flex items-center justify-center transition-colors',
        copied
          ? 'text-category-search bg-category-search/10 border-category-search/30'
          : 'text-muted-foreground hover:text-foreground',
        className,
        "min-h-11 min-w-11 sm:pointer-fine:min-h-0 sm:pointer-fine:min-w-0",
      )}
    >
      <IconComponent
        className={cn('size-3.5 transition-transform duration-150', copied && 'scale-110')}
        aria-hidden="true"
      />
    </Button>
    <span role="status" className="sr-only">{copied ? 'Copied to clipboard' : ''}</span>
    </span>
  );
}
