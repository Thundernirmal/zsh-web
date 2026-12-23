import { expect, test } from '@playwright/test';

test('a blocked clipboard opens a dialog that names the problem and can be closed', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {
			throw new Error('Clipboard blocked');
		} } });
	});
	await page.goto('/get-started/');
	await page.locator('[data-shell-snippet][data-copy-ready="true"]').first().getByRole('button').click();
	const dialog = page.getByRole('dialog', { name: /^The clipboard is not available\. Copy this \S+ manually\.$/ });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('textbox')).toBeFocused();
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect(dialog).toBeHidden();
});
