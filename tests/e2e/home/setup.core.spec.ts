import { expect, test } from '@playwright/test';
import source from '../../../src/data/source.json' with { type: 'json' };
import { expectRoute, headerLink } from '../helpers';

test('setup and troubleshooting are reachable from the homepage', async ({ page }) => {
	// The entrance animation makes Playwright scroll again, and smooth scrolling then moves the link during the click.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	await page.evaluate(() => document.fonts.ready);
	await page.locator('main').getByRole('link', { name: 'Get started', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Install the configuration' })).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition', /.+/);
	await page.locator('main').getByRole('link', { name: 'Troubleshooting', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Secret Service does not respond' })).toBeVisible();
});

test('homepage actions and guide content follow the site motion preference', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/');
	const homeAction = page.locator('main').getByRole('link', { name: 'Get started', exact: true });
	await expect(homeAction).toHaveAttribute('href', '/get-started/');
	await expect(page.locator('main').getByRole('link', { name: 'Browse commands', exact: true })).toHaveCount(0);
	expect(await page.locator('#home-page-header').evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none');

	await page.goto('/get-started/');
	const guideContent = page.locator('main > .steps');
	expect(await guideContent.evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none');

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.reload();
	expect(await guideContent.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
});

test('getting started distinguishes and copies terminal commands and configuration', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
			document.documentElement.dataset.copiedText = text;
		} } });
	});
	await page.goto('/get-started/');
	const snippets = page.locator('[data-shell-snippet]');
	// The sequence is the same as in the Guide: the completion line, the source block, a new shell, then the checks.
	const sequence = [
		['Run in terminal', /^git clone --branch v[\d.]+ /],
		['Add to ~/.zshrc', /^autoload -Uz compinit && compinit -i$/],
		['Add to ~/.zshrc', /^if \[ -r /],
		['Run in terminal', /^exec zsh$/],
		['Run in terminal', /check-deps\.sh$/],
		['Run in terminal', /^zdoctor$/],
		['Run in terminal', /^zhelp$/],
		['Add to ~/.zshrc', /^typeset -g ZSH_UI_THEME=/],
		['Run in terminal', /fetch --tags && .* checkout v[\d.]+$/],
		['Run in terminal', /^rm -rf "\$HOME\/\.config\/zsh"$/],
	] as const;
	await expect(snippets).toHaveCount(sequence.length);
	for (const [index, [label, code]] of sequence.entries()) {
		await expect(snippets.nth(index)).toHaveAccessibleName(label);
		await expect(snippets.nth(index).locator('[data-shell-code]')).toHaveText(code);
	}
	await expect(snippets.filter({ hasText: 'git clone' }).locator('[data-shell-prompt]')).toHaveText('$');
	await expect(snippets.filter({ hasText: 'source "$HOME/.config/zsh/init.zsh"' }).locator('[data-shell-prompt]')).toHaveCount(0);
	const copyButtons = snippets.getByRole('button', { name: /^Copy/ });
	await expect(copyButtons).toHaveCount(sequence.length);
	if ((page.viewportSize()?.width ?? 0) < 640) {
		for (const button of await copyButtons.all()) {
			const box = await button.boundingBox();
			expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		}
	}

	const cloneSnippet = snippets.filter({ hasText: 'git clone' });
	const copyClone = cloneSnippet.getByRole('button', { name: 'Copy clone command', exact: true });
	await expect(cloneSnippet).toHaveAttribute('data-copy-ready', 'true');
	await copyClone.click();
	await expect(page.locator('html')).toHaveAttribute(
		'data-copied-text',
		`git clone --branch ${source.release} https://github.com/Thundernirmal/zsh.git "$HOME/.config/zsh"`,
	);
	await expect(cloneSnippet.getByRole('status')).toHaveText('Copied to clipboard');

	const configSnippet = snippets.filter({ hasText: 'source "$HOME/.config/zsh/init.zsh"' });
	await configSnippet.getByRole('button', { name: 'Copy source block', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute(
		'data-copied-text',
		'if [ -r "$HOME/.config/zsh/init.zsh" ]; then\n  source "$HOME/.config/zsh/init.zsh"\nfi',
	);
	await expect(configSnippet.getByRole('button', { name: 'Copied to clipboard', exact: true })).toBeVisible();
});

test('getting started offers a blocked command for manual copying', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {
			throw new Error('Clipboard blocked');
		} } });
	});
	await page.goto('/get-started/');
	const zdoctorSnippet = page.locator('[data-shell-snippet]').filter({ hasText: 'zdoctor' });
	const copy = zdoctorSnippet.getByRole('button', { name: 'Copy zdoctor command', exact: true });
	await copy.click();
	const dialog = page.getByRole('dialog', { name: /\bcommand\b/ });
	await expect(dialog.getByRole('textbox')).toHaveValue('zdoctor');
	await expect(dialog.getByRole('textbox')).toBeFocused();
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect(dialog).toBeHidden();
	await expect(copy).toBeFocused();
	await expect(zdoctorSnippet.getByRole('status')).toHaveText('');
	await expect(zdoctorSnippet.getByText('zdoctor', { exact: true })).toBeVisible();
});

test('reading links are visually distinct without hover', async ({ page }) => {
	await page.goto('/get-started/');
	const inlineLink = page.getByRole('link', { name: 'zdoctor', exact: true });
	const navigationLink = page.getByRole('link', { name: 'Browse commands', exact: true });
	for (const link of [inlineLink, navigationLink]) {
		const styles = await link.evaluate((element) => {
			const style = getComputedStyle(element);
			const parentStyle = getComputedStyle(element.parentElement as HTMLElement);
			return {
				color: style.color,
				parentColor: parentStyle.color,
				decoration: style.textDecorationLine,
			};
		});
		expect(styles.decoration).toContain('underline');
		expect(styles.color).not.toBe(styles.parentColor);
	}
	expect((await inlineLink.boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(32);
});

test('a late copy rejection stays silent once the page changes', async ({ page }) => {
	// The clipboard holds each write open until the test rejects it.
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => new Promise<void>((_, reject) => {
			(window as unknown as { rejectClipboard: () => void }).rejectClipboard = () => reject(new Error('Clipboard blocked'));
			document.documentElement.dataset.clipboardPending = 'true';
		}) } });
	});
	const rejectLate = async () => {
		await page.evaluate(async () => {
			(window as unknown as { rejectClipboard: () => void }).rejectClipboard();
			await new Promise((resolve) => setTimeout(resolve, 100));
		});
		// The dialog is built on first use, so it must not exist at all.
		await expect(page.locator('#manual-copy')).toHaveCount(0);
	};

	await page.goto('/get-started/');
	await page.locator('[data-shell-snippet]').filter({ hasText: 'zdoctor' })
		.getByRole('button', { name: 'Copy zdoctor command', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-pending', 'true');
	await headerLink(page, '/docs/').click();
	await expectRoute(page, '/docs/');
	await expect(page.locator('[data-shell-snippet]')).toHaveCount(0);
	await rejectLate();
});
