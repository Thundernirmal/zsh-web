import { expect, test } from '@playwright/test';
import source from '../../../src/data/source.json' with { type: 'json' };

const clone = `git clone --branch ${source.release} https://github.com/Thundernirmal/zsh.git "$HOME/.config/zsh"`;

test('the install command is the command of the Guide, for the release that the site documents', async ({ page }) => {
	await page.goto('/docs/installation/');
	await expect(page.locator('main pre code').filter({ hasText: 'git clone' })).toHaveText(clone);
	for (const route of ['/', '/get-started/']) {
		await page.goto(route);
		await expect(page.locator('[data-shell-snippet]').filter({ hasText: 'git clone' }).locator('[data-shell-code]'), route).toHaveText(clone);
	}
});
