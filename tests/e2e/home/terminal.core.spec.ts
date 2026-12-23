import { expect, test } from '@playwright/test';

test('terminal prompt cursor is aligned inline with the prompt indicator', async ({ page }) => {
	// motion-safe entrance animations skew boundingBox() while in flight; measure at rest.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const route of ['/', '/404.html']) {
		await page.goto(route);
		await page.evaluate(() => document.fonts.ready);
		const chevron = page.locator('pre code svg.lucide-chevron-right').last();
		const cursor = page.locator('pre code .bg-category-packages').first();
		await expect(chevron).toBeVisible();
		await expect(cursor).toBeVisible();

        await expect.poll(async () => page.evaluate(() => {
          // After a typed command the cursor follows its last visible line, which wraps on narrow phones.
          const element = document.querySelector('pre code .bg-category-packages');
          const cursor = element?.getBoundingClientRect();
          const typed = element?.previousElementSibling;
          const chevron = typed?.matches('.text-foreground')
            ? Array.from(typed.getClientRects()).at(-1)
            : Array.from(document.querySelectorAll('pre code svg.lucide-chevron-right')).at(-1)?.getBoundingClientRect();
          return chevron && cursor ? Math.abs(chevron.y + chevron.height / 2 - cursor.y - cursor.height / 2) : Infinity;
        })).toBeLessThanOrEqual(1);
	}
});

test('homepage terminal keeps example comments beside their command', async ({ page }) => {
	await page.goto('/');
	const command = page.locator('main figure pre span.align-middle', { hasText: 'upkg search ripgrep' });
	await expect(command).toBeVisible();
	const comment = command.locator('span', { hasText: /^\s*# search all detected managers$/ });
	if ((page.viewportSize()?.width ?? 0) < 640) {
		// Phones drop the comment instead of wrapping it onto a line of its own.
		await expect(comment).toBeHidden();
		expect((await command.innerText()).trim()).toBe('upkg search ripgrep');
	} else {
		await expect(comment).toBeVisible();
		// The comment starts on the command's own line.
		const lines = await command.evaluate((element) => {
			const commandTop = element.getClientRects()[0].top;
			const commentTop = element.querySelector('span')!.getClientRects()[0].top;
			return { commandTop, commentTop };
		});
		expect(Math.abs(lines.commentTop - lines.commandTop)).toBeLessThanOrEqual(2);
	}
});

test('a phone shows the terminal text at 13px and a desktop shows it at 14px', async ({ page }) => {
	for (const route of ['/', '/404.html']) {
		await page.goto(route);
		const phone = (page.viewportSize()?.width ?? 0) < 640;
		await expect(page.locator('.terminal-body')).toHaveCSS('font-size', phone ? '13px' : '14px');
	}
});
