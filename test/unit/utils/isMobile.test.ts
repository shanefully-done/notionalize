import { afterEach, describe, expect, it, vi } from 'vitest';
import { Platform } from 'obsidian';
import { isMobile } from '../../../src/utils/isMobile';

// Stubs the touch screen and the viewport width the rule reads
function stubDevice(maxTouchPoints: number, innerWidth: number, isPhone: boolean): void {
	vi.stubGlobal('navigator', { maxTouchPoints });
	vi.stubGlobal('window', { innerWidth });
	Platform.isPhone = isPhone;
}

describe('isMobile', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		Platform.isPhone = false;
	});

	it('is false on a device without touch, however narrow', () => {
		stubDevice(0, 390, true);
		expect(isMobile()).toBe(false);
	});

	it('is true on a phone in landscape, wider than the breakpoint', () => {
		stubDevice(5, 844, true);
		expect(isMobile()).toBe(true);
	});

	it('is true on a touch screen narrower than the breakpoint', () => {
		stubDevice(5, 767, false);
		expect(isMobile()).toBe(true);
	});

	it('is false on a tablet at the breakpoint', () => {
		stubDevice(5, 768, false);
		expect(isMobile()).toBe(false);
	});

	it('is false on a wide touch screen', () => {
		stubDevice(5, 1200, false);
		expect(isMobile()).toBe(false);
	});
});
