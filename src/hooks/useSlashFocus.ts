import { useEffect, type RefObject } from 'react';

// Command accordion triggers are real buttons; tip rows opt into keyboard
// navigation by rendering an explicit tabindex attribute (roving focus).
const NAVIGATION_SELECTOR =
	'[data-command] button[data-slot="accordion-trigger"], [role="listitem"][tabindex]';
const ROW_SELECTOR = '[data-command], [role="listitem"][tabindex]';

interface UseSlashFocusOptions {
  onClear?: () => void;
  onCloseExpanded?: () => void;
}

export function useSlashFocus(
  ref: RefObject<HTMLInputElement | null>,
  options?: UseSlashFocusOptions,
) {
  const onClear = options?.onClear;
  const onCloseExpanded = options?.onCloseExpanded;

  useEffect(() => {
    const moveListFocus = (event: KeyboardEvent, direction: 1 | -1) => {
      const triggers = Array.from(
        document.querySelectorAll<HTMLElement>(NAVIGATION_SELECTOR),
      );
      if (triggers.length === 0) return;

      // Locate focus by its row so a control inside expanded details moves to
      // the neighbouring row instead of restarting from the top of the list.
      const active = document.activeElement;
      const activeRow = active?.closest(ROW_SELECTOR);
      const currentIndex = activeRow
        ? triggers.findIndex((t) => t === activeRow || t.closest(ROW_SELECTOR) === activeRow)
        : -1;
      const nextIndex =
        direction === 1
          ? currentIndex < triggers.length - 1
            ? currentIndex + 1
            : 0
          : currentIndex > 0
            ? currentIndex - 1
            : triggers.length - 1;
      const next = triggers[nextIndex];
      if (!next || next === active) return;

      // Hijack the key only once a valid target is resolved, so untouched
      // arrow keys keep scrolling the page normally.
      event.preventDefault();
      next.focus({ preventScroll: true });
      if (document.activeElement !== next) return;
      // A smooth scroll is slower than a key that the user holds.
      const instant = event.repeat || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      next.scrollIntoView({ block: 'nearest', behavior: instant ? 'instant' : 'smooth' });
    };

    const handler = (event: KeyboardEvent) => {
      const target = document.activeElement;
      const isInputFocused = target === ref.current;
      const isEditable =
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

      // '/' or Cmd/Ctrl+K shortcut to focus search
      const isSlash =
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditable;

      const isCmdOrCtrlK =
        (event.metaKey || event.ctrlKey) &&
        (event.key === 'k' || event.key === 'K');

      if (isSlash || isCmdOrCtrlK) {
        event.preventDefault();
        ref.current?.focus();
        if (isCmdOrCtrlK) {
          ref.current?.select();
        }
        return;
      }

      // Escape to clear search or collapse item
      if (event.key === 'Escape') {
        if (isInputFocused) {
          if (ref.current?.value) {
            onClear?.();
          } else {
            ref.current?.blur();
          }
        } else if (onCloseExpanded && (target === document.body || target?.closest(ROW_SELECTOR))) {
          // Focus in the panel would go to the page when the panel closes. Give it to the row.
          const openRow = document.querySelector<HTMLElement>('[data-command] button[aria-expanded="true"]');
          onCloseExpanded();
          if (!openRow || (target instanceof HTMLElement && target.matches(NAVIGATION_SELECTOR))) return;
          openRow.focus({ preventScroll: true });
          requestAnimationFrame(() => openRow.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
        }
        return;
      }

      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      // The arrow key goes from the search field to the first row.
      if (isInputFocused && event.key === 'ArrowDown') {
        moveListFocus(event, 1);
        return;
      }
      // j and k are for the list only (WCAG 2.1.4). Arrow keys operate only on a
      // row, so they scroll the page in all other places, also in a panel.
      if (isEditable || !target?.closest(ROW_SELECTOR)) return;
      const onRowTrigger = target.matches(NAVIGATION_SELECTOR);
      if (event.key === 'j' || (event.key === 'ArrowDown' && onRowTrigger)) {
        moveListFocus(event, 1);
      } else if (event.key === 'k' || (event.key === 'ArrowUp' && onRowTrigger)) {
        moveListFocus(event, -1);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClear, onCloseExpanded, ref]);

  // The keyboard of a phone covers the lower half of the page. Move the field
  // to the top, so the first results are visible above the keyboard.
  useEffect(() => {
    const field = ref.current;
    if (!field) return;
    const move = () => field.scrollIntoView({ block: 'start', behavior: 'instant' });
    const onFocus = () => {
      if (!window.matchMedia('(pointer: coarse)').matches) return;
      move();
      // The browser can move the page again when the keyboard opens.
      window.visualViewport?.addEventListener('resize', move, { once: true });
    };
    const onBlur = () => window.visualViewport?.removeEventListener('resize', move);
    field.addEventListener('focus', onFocus);
    field.addEventListener('blur', onBlur);
    return () => {
      onBlur();
      field.removeEventListener('focus', onFocus);
      field.removeEventListener('blur', onBlur);
    };
  }, [ref]);
}
