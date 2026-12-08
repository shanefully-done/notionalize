import type { ObsidianPage } from './ObsidianPage';
import { TIMEOUTS } from './constants';

// Phone viewport of the emulation (CSS pixels, 1 dpr so screenshots keep it)
export const PHONE_VIEWPORT = { width: 390, height: 844 };
// Wide touch viewport (a tablet) and a phone turned sideways
export const TABLET_VIEWPORT = { width: 1024, height: 768 };
export const LANDSCAPE_PHONE_VIEWPORT = { width: 844, height: 390 };

export interface Viewport { width: number; height: number }

export interface MobileOptions {
	/** A phone-sized (390×844) touch screen, or a tablet/wide one at the current window width. */
	phone?: boolean;
}

export interface MobileState {
	mobile: boolean;
	phone: boolean;
	tablet: boolean;
	width: number;
	height: number;
	maxTouchPoints: number;
	devicePixelRatio: number;
}

const MARKER = '__notionalE2EReload';

/**
 * Turns on Obsidian's own mobile emulation (`app.emulateMobile`, the mode of its
 * mobile development workflow): it writes a flag to localStorage and reloads the
 * window, which then renders the mobile UI (mobile toolbar, drawers, `is-mobile`
 * body class). The viewport (phone) and touch support are Chromium/CDP
 * emulation, added here. Only the UI is emulated: the app stays desktop
 * Electron, so `Platform.isDesktopApp` stays true.
 */
export async function emulateMobile(page: ObsidianPage, options: MobileOptions = {}): Promise<void> {
	const phone = options.phone ?? true;
	await applyViewport(page, phone);
	await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
	await setMobileMode(page, true);
}

/** Back to the desktop UI: no touch emulation, the real window size. */
export async function emulateDesktop(page: ObsidianPage): Promise<void> {
	await page.send('Emulation.clearDeviceMetricsOverride');
	await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
	await setMobileMode(page, false);
}

/** What Obsidian and the plugin see: body classes and the viewport. */
export function mobileState(page: ObsidianPage): Promise<MobileState> {
	return page.evaluate(() => ({
		mobile: document.body.classList.contains('is-mobile'),
		phone: document.body.classList.contains('is-phone'),
		tablet: document.body.classList.contains('is-tablet'),
		width: innerWidth,
		height: innerHeight,
		maxTouchPoints: navigator.maxTouchPoints,
		devicePixelRatio: devicePixelRatio,
	}));
}

async function applyViewport(page: ObsidianPage, phone: boolean): Promise<void> {
	if (!phone) {
		await page.send('Emulation.clearDeviceMetricsOverride');
		return;
	}
	await setMobileViewport(page, PHONE_VIEWPORT);
}

/**
 * Resizes the emulated touch viewport, keeping mobile mode and touch support:
 * a tablet, a landscape phone, or back to the phone one.
 */
export async function setMobileViewport(page: ObsidianPage, viewport: Viewport): Promise<void> {
	await page.send('Emulation.setDeviceMetricsOverride', {
		width: viewport.width,
		height: viewport.height,
		screenWidth: viewport.width,
		screenHeight: viewport.height,
		deviceScaleFactor: 1,
		mobile: true,
	});
	await page.waitFor((w: number, h: number) => innerWidth === w && innerHeight === h, viewport.width, viewport.height);
}

/** Calls app.emulateMobile and waits for the reloaded app with the wanted mode. */
async function setMobileMode(page: ObsidianPage, mobile: boolean): Promise<void> {
	await page.evaluate((on: boolean, marker: string) => {
		(window as unknown as Record<string, unknown>)[marker] = true;
		(app as unknown as { emulateMobile(on: boolean): void }).emulateMobile(on);
	}, mobile, MARKER);
	const end = Date.now() + TIMEOUTS.launch;
	let last: ({ ready: boolean } & Partial<MobileState>) | null = null;
	while (Date.now() < end) {
		last = await page.evaluate((marker: string) => {
			if ((window as unknown as Record<string, unknown>)[marker]) return { ready: false };
			const ready = typeof app !== 'undefined' && !!app.workspace?.layoutReady && !!app.plugins?.plugins?.notionalize;
			return {
				ready,
				mobile: document.body.classList.contains('is-mobile'),
				phone: document.body.classList.contains('is-phone'),
				tablet: document.body.classList.contains('is-tablet'),
				width: innerWidth,
				height: innerHeight,
				maxTouchPoints: navigator.maxTouchPoints,
				devicePixelRatio: devicePixelRatio,
			};
		}, MARKER).catch(() => null);
		if (last?.ready && last.mobile === mobile) return;
		await new Promise(resolve => setTimeout(resolve, 100));
	}
	throw new Error(`emulateMobile(${String(mobile)}): the app did not come back (last: ${JSON.stringify(last)})`);
}
