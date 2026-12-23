import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4173);
const specs = (...suffixes: string[]) => suffixes.map((suffix) => `**/*.${suffix}.spec.ts`);

export default defineConfig({
	testDir: './tests/e2e',
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 2 : 0,
	workers: process.env.CI ? 2 : undefined,
	// Shared CI runners stall under load; assertions still pass as soon as they hold.
	expect: { timeout: process.env.CI ? 10_000 : 5_000 },
	reporter: process.env.CI ? [['html', { open: 'never' }], ['github']] : 'list',
	use: {
		baseURL: `http://127.0.0.1:${port}`,
		trace: 'on-first-retry',
	},
	// The folder of a spec shows which part of the site owns it. The suffix of a
	// spec selects its projects. Behavior specs (`core`) run in every engine.
	// Accessibility audits run in both Chromium projects, and build-output
	// contracts once, because neither depends on the browser engine.
	projects: [
		{ name: 'desktop-firefox', testMatch: specs('core'), use: { ...devices['Desktop Firefox'] } },
		{ name: 'mobile-webkit', testMatch: specs('core', 'mobile'), use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } },
		{
			name: 'desktop-chrome',
			testMatch: specs('core', 'desktop', 'performance', 'a11y', 'build'),
			use: { ...devices['Desktop Chrome'] },
		},
		{
			name: 'mobile-chrome',
			testMatch: specs('core', 'mobile', 'a11y'),
			use: { ...devices['Pixel 7'], viewport: { width: 320, height: 800 } },
		},
	],
	webServer: {
		command: `astro preview --ignore-lock --host 127.0.0.1 --port ${port}`,
		url: `http://127.0.0.1:${port}`,
		reuseExistingServer: false,
		timeout: 30_000,
	},
});
