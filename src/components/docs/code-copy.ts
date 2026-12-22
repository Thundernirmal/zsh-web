// Guide code blocks gain a copy action only once JavaScript runs, so static
// HTML, DOM budgets and no-JavaScript readers are unaffected. The button sits
// in a toolbar above the code, outside the horizontally scrolling <pre>, so
// it can never cover a line at any scroll position. A blocked clipboard opens the
// shared manual-copy dialog with the code selected.
import { copyText } from '@/lib/copy';

const label = 'Copy code';
const copied = 'Copied to clipboard';
const enhance = () => {
  for (const pre of document.querySelectorAll<HTMLPreElement>('.markdown-doc pre:not([data-copy-ready])')) {
    pre.dataset.copyReady = '';
    const wrapper = document.createElement('div');
    const bar = document.createElement('div');
    const language = document.createElement('span');
    const button = document.createElement('button');
    const status = document.createElement('span');
    wrapper.className = 'code-block';
    bar.className = 'code-block-bar';
    language.textContent = pre.querySelector('code')?.className.match(/language-(\S+)/)?.[1] ?? 'Code';
    bar.append(language, button);
    button.type = 'button';
    button.className = 'code-copy';
    status.setAttribute('role', 'status');
    status.className = 'sr-only';
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request = 0;
    const reset = () => {
      button.textContent = 'Copy';
      button.setAttribute('aria-label', label);
      status.textContent = '';
    };
    reset();
    button.addEventListener('click', async () => {
      clearTimeout(timer);
      reset();
      // Only the latest click reports; a superseded one stays silent.
      const current = ++request;
      const isCurrent = () => current === request;
      if (!(await copyText((pre.textContent ?? '').replace(/\n$/, ''), 'code', button, isCurrent)) || !isCurrent()) return;
      button.textContent = 'Copied';
      button.setAttribute('aria-label', copied);
      status.textContent = copied;
      timer = setTimeout(reset, 1600);
    });
    pre.replaceWith(wrapper);
    wrapper.append(bar, pre, status);
  }
};
document.addEventListener('astro:page-load', enhance);
enhance();
