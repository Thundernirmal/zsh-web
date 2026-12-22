/**
 * Clipboard writes shared by every copy action. On success the device gives a short haptic,
 * as on nirmalkatariya.com. When the clipboard is unavailable (blocked permission, insecure
 * context), a dialog offers the text already selected for manual copying, like the
 * portfolio's email fallback. The dialog is built on first use, so pages carry no extra DOM.
 */
import { haptic } from '@/lib/haptics';

function manualCopy(text: string, noun: string, opener: HTMLElement): void {
  let dialog = document.getElementById('manual-copy') as HTMLDialogElement | null;
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'manual-copy';
    dialog.className = 'manual-copy';
    dialog.setAttribute('aria-labelledby', 'manual-copy-title');
    dialog.innerHTML =
      '<form method="dialog"><p id="manual-copy-title"></p><textarea readonly spellcheck="false" translate="no" aria-labelledby="manual-copy-title"></textarea><button>Close</button></form>';
    // A click on the backdrop lands on the dialog itself, outside the form.
    dialog.addEventListener('click', (event) => {
      if (event.target === event.currentTarget) (event.currentTarget as HTMLDialogElement).close();
    });
    // Keys stay inside the modal: Escape closes only the dialog, and page shortcuts
    // (collapse on Escape, j/k, "/", Ctrl+K) must not act on the page behind it.
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    document.body.append(dialog);
  }
  const field = dialog.querySelector('textarea')!;
  dialog.querySelector('p')!.textContent = `The clipboard is not available. Copy this ${noun} manually.`;
  field.value = text;
  field.rows = Math.min(8, text.split('\n').length);
  // Return to the copy control even where a click doesn't focus buttons (Safari).
  dialog.addEventListener('close', () => opener.isConnected && opener.focus(), { once: true });
  dialog.showModal();
  field.focus();
  field.setSelectionRange(0, text.length);
}

/**
 * Copies `text`, resolving true on success. A failure opens the manual-copy dialog, but only
 * while the action is still live: `opener` is in the page and `isCurrent` (the caller's
 * check that no newer copy superseded this one) holds. A rejection can arrive late, after
 * the reader collapsed or filtered out the command or moved to another page, and must not
 * then pull up a modal with old text and take focus.
 */
export async function copyText(
  text: string,
  noun: string,
  opener: HTMLElement,
  isCurrent: () => boolean = () => true,
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    if (opener.isConnected && isCurrent()) manualCopy(text, noun, opener);
    return false;
  }
  haptic('success');
  return true;
}
