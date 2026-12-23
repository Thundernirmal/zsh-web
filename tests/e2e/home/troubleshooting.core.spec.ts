import { expect, test } from '@playwright/test';

test('troubleshooting starts with commands that operate before the configuration loads', async ({ page }) => {
	await page.goto('/troubleshooting/');
	const commands = await page.locator('[data-shell-snippet][data-copy-noun="command"] [data-shell-code]').allTextContents();
	expect(commands.slice(0, 4)).toEqual([
		'ls -l "$HOME/.config/zsh/init.zsh"',
		`grep -n 'config/zsh/init.zsh' "$HOME/.zshrc"`,
		'exec zsh',
		'$HOME/.config/zsh/scripts/check-deps.sh',
	]);
	// The first word must be a program or a Zsh builtin, and not a command of the configuration.
	const available = ['ls', 'grep', 'exec', 'zsh', 'fzf', 'command'];
	for (const command of commands) {
		const [first] = command.split(' ');
		expect(available.includes(first) || first === '$HOME/.config/zsh/scripts/check-deps.sh', command).toBe(true);
	}
	await expect(page.locator('[data-shell-snippet] [data-copy-button]')).toHaveCount(await page.locator('[data-shell-snippet]').count());
});

test('the icon help gives a setting for the configuration and a setting for lsd', async ({ page }) => {
	await page.goto('/troubleshooting/#icons');
	const icons = page.locator('#icons');
	await expect(icons.getByRole('group', { name: 'Add to ~/.zshrc' }).locator('[data-shell-code]')).toHaveText('NO_NERD_FONT=1');
	await expect(icons.getByRole('group', { name: 'Add to ~/.config/lsd/config.yaml' }).locator('[data-shell-code]')).toHaveText('icons:\n  when: never');
	await expect(icons).not.toContainText('ZSH_UI_GLYPHS=nerd');
});

test('the section links of the setup pages open each section below the header', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const route of ['/get-started/', '/troubleshooting/']) {
		await page.goto(route);
		await page.evaluate(() => document.fonts.ready);
		const links = page.getByRole('navigation', { name: 'Sections of this page' }).getByRole('link');
		await expect(links).toHaveCount(await page.locator('.steps > section').count());
		for (const link of await links.all()) {
			const heading = page.locator(`${await link.getAttribute('href')} h2`);
			await expect(heading).toHaveCount(1);
			await link.click();
			await expect(heading).toBeInViewport();
			const header = (await page.locator('[data-site-header]').boundingBox())!;
			expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);
		}
	}
});

test('the file name of a setting is fully visible at each width', async ({ page }) => {
	for (const width of [320, 360, 768]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto('/troubleshooting/#icons');
		const label = page.locator('#icons').getByText('Add to ~/.config/lsd/config.yaml', { exact: true });
		await expect(label).toBeVisible();
		expect(await label.evaluate((element) => element.scrollWidth - element.clientWidth), `${width}px`).toBeLessThanOrEqual(0);
	}
});
