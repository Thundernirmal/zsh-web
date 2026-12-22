import { expect, type Page } from '@playwright/test';

/** One rendered frame of the header's current-section line, in header-local coordinates. */
export interface UnderlineFrame {
	t: number;
	lines: number;
	/** Line top minus header top: the line may move vertically only with the header. */
	top: number | null;
	/** Line left minus navigation row left. */
	left: number | null;
	width: number | null;
	insideHeader: boolean;
	ownSnapshot: boolean;
	/** Header top and bottom in the viewport: the header never moves. */
	headerTop: number | null;
	headerBottom: number | null;
	headerTransform: string | null;
}

export interface UnderlineRecording {
	frames: UnderlineFrame[];
	/** The line's animation keyframes at each page swap, as `translate` values. */
	slides: string[][];
	/** Whether each swap's slide was held at its first keyframe until the view transition paints. */
	held: boolean[];
	swaps: number;
}

/**
 * Records the underline on every animation frame while `action` runs, until `settle` ms after the
 * last of `swaps` page swaps. The recorder lives on the window, which the router keeps across swaps.
 */
export async function recordUnderlineFrames(page: Page, action: () => Promise<unknown>, { settle = 700, swaps = 1 } = {}): Promise<UnderlineRecording> {
	await page.evaluate(({ settleMs, expectedSwaps }) => {
		const recording: UnderlineRecording & { done: boolean } = { frames: [], slides: [], held: [], swaps: 0, done: false };
		(window as unknown as { underlineRecording: typeof recording }).underlineRecording = recording;
		const start = performance.now();
		let lastSwap = 0;
		const onSwap = () => {
			lastSwap = performance.now();
			recording.swaps += 1;
			const line = document.querySelector<HTMLElement>('[data-site-header] .site-nav-underline');
			const animations = line?.getAnimations() ?? [];
			recording.slides.push(animations.flatMap((animation) =>
				(animation.effect as KeyframeEffect).getKeyframes().map((keyframe) => String(keyframe.translate ?? keyframe.transform ?? ''))));
			if (animations[0]) recording.held.push(animations[0].playState === 'paused' && Number(animations[0].currentTime) === 0);
		};
		document.addEventListener('astro:after-swap', onSwap);
		const tick = () => {
			const now = performance.now();
			const header = document.querySelector('[data-site-header]');
			const nav = header?.querySelector('nav');
			const line = header?.querySelector<HTMLElement>('.site-nav-underline');
			const headerBox = header?.getBoundingClientRect();
			const box = line?.getBoundingClientRect();
			recording.frames.push({
				t: now - start,
				lines: document.querySelectorAll('.site-nav-underline').length,
				top: box && headerBox ? box.top - headerBox.top : null,
				left: box && nav ? box.left - nav.getBoundingClientRect().left : null,
				width: box ? box.width : null,
				insideHeader: Boolean(box && headerBox && box.top >= headerBox.top && box.bottom <= headerBox.bottom),
				ownSnapshot: (line ? getComputedStyle(line).viewTransitionName !== 'none' : false)
					|| document.documentElement.getAnimations({ subtree: true }).some((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement?.includes('site-nav-underline') ?? false),
				headerTop: headerBox ? headerBox.top : null,
				headerBottom: headerBox ? headerBox.bottom : null,
				headerTransform: header ? getComputedStyle(header).transform : null,
			});
			if ((recording.swaps >= expectedSwaps && now - lastSwap > settleMs) || now - start > 15_000) {
				recording.done = true;
				document.removeEventListener('astro:after-swap', onSwap);
			} else requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}, { settleMs: settle, expectedSwaps: swaps });
	await action();
	await page.waitForFunction(() => (window as unknown as { underlineRecording: { done: boolean } }).underlineRecording.done, undefined, { timeout: 20_000 });
	return page.evaluate(() => (window as unknown as { underlineRecording: UnderlineRecording }).underlineRecording);
}

/**
 * Where the current section's line should sit: from the first visible glyph (the icon when shown)
 * to the label's last glyph, excluding its trailing letter-spacing, in header-local coordinates.
 */
export function expectedUnderline(page: Page, label: string) {
	return page.locator('[data-site-header]').getByRole('link', { name: label, exact: true }).evaluate((link) => {
		const content = link.querySelector<HTMLElement>('.site-nav-label')!;
		const icon = content.querySelector('svg');
		const nav = link.closest('nav')!.getBoundingClientRect();
		const contentBox = content.getBoundingClientRect();
		const iconBox = icon?.getBoundingClientRect();
		const start = iconBox && iconBox.width > 0 ? iconBox.left : contentBox.left;
		const trailing = Number.parseFloat(getComputedStyle(content).letterSpacing) || 0;
		return { left: start - nav.left, width: contentBox.right - trailing - start, iconShown: Boolean(iconBox && iconBox.width > 0) };
	});
}

/**
 * Every frame keeps exactly one line, drawn inside the header at one header-local height, with no
 * view-transition snapshot of its own; every slide is horizontal only; the left edge moves
 * monotonically (unless a second navigation reverses it) and settles at `to`.
 */
export function expectHorizontalSlide({ frames, slides, held, swaps }: UnderlineRecording, to: { left: number; width: number }, { monotonic = true } = {}) {
	expect(swaps).toBeGreaterThan(0);
	// Headless WebKit paints view transitions at a few frames per second, so only a handful is required.
	expect(frames.length).toBeGreaterThanOrEqual(4);
	for (const frame of frames) {
		expect(frame.lines, `frame at ${Math.round(frame.t)}ms`).toBe(1);
		expect(frame.insideHeader, `frame at ${Math.round(frame.t)}ms`).toBe(true);
		expect(frame.ownSnapshot, `frame at ${Math.round(frame.t)}ms`).toBe(false);
	}
	expectHeaderLocked(frames);
	const tops = new Set(frames.map((frame) => Math.round((frame.top ?? NaN) * 2) / 2));
	expect([...tops]).toHaveLength(1);
	// The slide started at the swap, and it moves along x alone.
	expect(slides.flat().length).toBeGreaterThan(0);
	// Held at the old link until the view transition paints, so WebKit does not spend the slide
	// setting the transition up.
	expect(held.length).toBeGreaterThan(0);
	for (const value of held) expect(value).toBe(true);
	// An x offset with no y component ("12px", "12px 0" or "12px 0px", as engines serialise it).
	for (const value of slides.flat()) expect(value).toMatch(/^-?[\d.]+(e-?\d+)?(px)?( 0(px)?)?$/);
	const lefts = frames.map((frame) => frame.left ?? NaN);
	const [first, last] = [lefts[0]!, lefts.at(-1)!];
	const direction = Math.sign(last - first);
	if (monotonic) {
		for (let index = 1; index < lefts.length; index += 1) {
			expect((lefts[index]! - lefts[index - 1]!) * direction, `left edge reversed at frame ${index}`).toBeGreaterThanOrEqual(-0.5);
		}
	}
	const settled = frames.at(-1)!;
	expect(Math.abs((settled.left ?? NaN) - to.left)).toBeLessThan(0.75);
	expect(Math.abs((settled.width ?? NaN) - to.width)).toBeLessThan(0.75);
}

/** The header sits at the top of the viewport, untransformed and fully in view, in every frame. */
export function expectHeaderLocked(frames: Pick<UnderlineFrame, 't' | 'headerTop' | 'headerBottom' | 'headerTransform'>[]) {
	const bottoms = new Set<number>();
	for (const frame of frames) {
		expect(frame.headerTop, `header top at ${Math.round(frame.t)}ms`).toBe(0);
		expect(frame.headerTransform, `header transform at ${Math.round(frame.t)}ms`).toBe('none');
		bottoms.add(Math.round(frame.headerBottom ?? NaN));
	}
	expect([...bottoms], 'header height').toHaveLength(1);
}

/** Records the header box on every frame while `action` runs. */
export async function recordHeaderFrames(page: Page, action: () => Promise<unknown>) {
	await page.evaluate(() => {
		const store = window as unknown as { headerFrames: Pick<UnderlineFrame, 't' | 'headerTop' | 'headerBottom' | 'headerTransform'>[]; headerRecording: boolean };
		store.headerFrames = [];
		store.headerRecording = true;
		const start = performance.now();
		const tick = () => {
			const header = document.querySelector('[data-site-header]');
			const box = header?.getBoundingClientRect();
			store.headerFrames.push({ t: performance.now() - start, headerTop: box ? box.top : null, headerBottom: box ? box.bottom : null, headerTransform: header ? getComputedStyle(header).transform : null });
			if (store.headerRecording) requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});
	await action();
	return page.evaluate(() => {
		const store = window as unknown as { headerFrames: Pick<UnderlineFrame, 't' | 'headerTop' | 'headerBottom' | 'headerTransform'>[]; headerRecording: boolean };
		store.headerRecording = false;
		return store.headerFrames;
	});
}
