import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { waitForDeepLinkedCommand } from '../helpers';

test('function syntax copy hands over a runnable example, not the template', async ({ page, browserName }) => {
	test.skip(browserName !== 'chromium', 'System clipboard permissions are Chromium-only; mocked failure/retry and share coverage runs on all engines.');
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	await expect(command.getByRole('heading', { name: 'Syntax', exact: true })).toBeVisible();
	await expect(command.getByText('upkg [command] [args] [flags]')).toBeVisible();

	const syntaxCopy = command.getByRole('button', { name: 'Copy example: upkg' });
	await expect(syntaxCopy).toBeVisible();
	// Click once; a copied button is renamed for 1.6s, so a retried click would stall.
	await syntaxCopy.click();
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('upkg');
});

test('command sharing copies its permanent static reference URL', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
			document.documentElement.dataset.copiedText = text;
		} } });
	});
	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	await command.getByRole('button', { name: 'Copy link to upkg', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-copied-text', 'https://zsh.nirmalkatariya.com/commands/upkg/');
});

test('copy rejection offers the text selected in a dialog, and retry succeeds', async ({ page }) => {
	await page.addInitScript(() => {
		let calls = 0;
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {
			document.documentElement.dataset.clipboardCalls = String(++calls);
			if (calls === 1) throw new Error('Clipboard blocked');
		} } });
	});
	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	const copy = command.getByRole('button', { name: 'Copy example: upkg', exact: true });
	await copy.focus();
	await copy.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-calls', '1');
	const dialog = page.getByRole('dialog', { name: 'Clipboard unavailable. Copy this text manually.' });
	await expect(dialog).toBeVisible();
	const field = dialog.getByRole('textbox');
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('upkg');
	expect(await field.evaluate((element: HTMLTextAreaElement) => element.value.slice(element.selectionStart, element.selectionEnd))).toBe('upkg');
	// The page-wide audit lives in a11y.spec.ts; check the failure state in place.
	expect((await new AxeBuilder({ page }).include('#manual-copy').analyze()).violations).toEqual([]);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(copy).toBeFocused();
	await expect(command.getByText('upkg [command] [args] [flags]', { exact: true })).toBeVisible();
	await copy.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-calls', '2');
	await expect(command.getByRole('status').filter({ hasText: 'Copied to clipboard' })).toHaveCount(1);
	await expect(dialog).toBeHidden();
});

test('a late copy rejection stays silent once its command collapses or the page changes', async ({ page }) => {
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

	await page.goto('/commands/?command=function%3Aupkg');
	const command = await waitForDeepLinkedCommand(page, 'upkg');
	const copy = command.getByRole('button', { name: 'Copy example: upkg', exact: true });
	await copy.focus();
	await copy.press('Enter');
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-pending', 'true');
	await page.keyboard.press('Escape');
	await expect(copy).toHaveCount(0);
	await rejectLate();

	await page.goto('/get-started/');
	await page.locator('[data-shell-snippet]').filter({ hasText: 'zdoctor' })
		.getByRole('button', { name: 'Copy zdoctor command', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-clipboard-pending', 'true');
	await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Docs', exact: true }).click();
	await expect(page).toHaveURL(/\/docs\/$/);
	await expect(page.locator('[data-shell-snippet]')).toHaveCount(0);
	await rejectLate();
});
