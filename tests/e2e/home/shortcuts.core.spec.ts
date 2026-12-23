import { expect, test, type Page } from '@playwright/test';
import { expectRoute, headerLink } from '../helpers';

const searchField = (page: Page) => page.locator('.home-search input');

/** The page script loads after the HTML. Only the shortcut itself is repeated, because it is safe to repeat. */
async function expectShortcut(page: Page, key: string) {
	await expect.poll(async () => {
		await page.keyboard.press(key);
		return searchField(page).evaluate((element) => element === document.activeElement);
	}, { message: key }).toBe(true);
}

test('the search shortcuts focus the home search and do not take keys from a field', async ({ page }) => {
	await page.goto('/');
	const field = searchField(page);
	await expectShortcut(page, 'ControlOrMeta+k');
	await field.fill('ab');
	await field.press('/');
	await expect(field).toHaveValue('ab/');

	await field.evaluate((element: HTMLInputElement) => element.blur());
	await page.keyboard.press('/');
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('ab/');
	await field.evaluate((element: HTMLInputElement) => element.setSelectionRange(0, 0));

	// Ctrl or Cmd+K also selects the text, so the next key replaces it.
	await page.keyboard.press('ControlOrMeta+k');
	await page.keyboard.press('x');
	await expect(field).toHaveValue('x');
});

test('the search shortcut operates one time after navigation in both directions', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/404.html');
	await expectShortcut(page, 'ControlOrMeta+k');
	await searchField(page).evaluate((element: HTMLInputElement) => element.blur());
	await expectShortcut(page, '/');
	await expect(searchField(page)).toHaveValue('');
	await page.locator('main a[href="/"]').click();
	await expectRoute(page, '/');
	await expectShortcut(page, '/');
	await headerLink(page, '/docs/').click();
	await expectRoute(page, '/docs/');
	await page.goBack();
	await expectRoute(page, '/');
	await expectShortcut(page, '/');
	// A second listener would focus the field two times for one key.
	const calls = await page.evaluate(() => {
		const field = document.querySelector<HTMLInputElement>('.home-search input')!;
		let count = 0;
		field.blur();
		field.focus = () => { count += 1; };
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
		return count;
	});
	expect(calls).toBe(1);
});

test('the shortcut hint is not on a touch device', async ({ page, isMobile }) => {
	for (const route of ['/', '/404.html']) {
		await page.goto(route);
		await expect(page.locator('.home-search .keyboard-hint')).toBeVisible({ visible: !isMobile });
	}
});
