import { describe, expect, it } from 'vitest';
import { canConvertHeic } from '../../../src/features/media-drop/canConvertHeic';
import { fitImageSize } from '../../../src/features/media-drop/fitImageSize';
import { isWebpEncodable } from '../../../src/features/media-drop/isWebpEncodable';

describe('isWebpEncodable', () => {
	it('accepts a probe that came back as WebP', () => {
		expect(isWebpEncodable('data:image/webp;base64,UklGRg==')).toBe(true);
	});

	it('rejects the PNG a WebView without a WebP encoder returns', () => {
		expect(isWebpEncodable('data:image/png;base64,iVBORw0KGgo=')).toBe(false);
		expect(isWebpEncodable('')).toBe(false);
	});
});

describe('canConvertHeic', () => {
	it('needs the desktop app on macOS', () => {
		expect(canConvertHeic(true, true)).toBe(true);
	});

	it('is off on the Windows desktop app and on iPads', () => {
		expect(canConvertHeic(true, false)).toBe(false);
		expect(canConvertHeic(false, true)).toBe(false);
		expect(canConvertHeic(false, false)).toBe(false);
	});
});

describe('fitImageSize', () => {
	it('caps a landscape photo on its long edge', () => {
		expect(fitImageSize(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
	});

	it('caps a portrait photo on its long edge', () => {
		expect(fitImageSize(3024, 4032, 2048)).toEqual({ width: 1536, height: 2048 });
	});

	it('keeps the aspect ratio within rounding', () => {
		expect(fitImageSize(5000, 2000, 2048)).toEqual({ width: 2048, height: 819 });
	});

	it('never upscales a small image', () => {
		expect(fitImageSize(800, 600, 2048)).toEqual({ width: 800, height: 600 });
		expect(fitImageSize(1, 1, 2048)).toEqual({ width: 1, height: 1 });
	});

	it('leaves the size alone without a cap', () => {
		expect(fitImageSize(4032, 3024, null)).toEqual({ width: 4032, height: 3024 });
		expect(fitImageSize(800, 600, null)).toEqual({ width: 800, height: 600 });
	});
});
