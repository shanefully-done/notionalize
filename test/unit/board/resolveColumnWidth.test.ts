import { describe, expect, it } from 'vitest';
import { DEFAULT_COLUMN_WIDTH, PHONE_COLUMN_MARGIN } from '../../../src/features/board/constants';
import { resolveColumnWidth } from '../../../src/features/board/layout/resolveColumnWidth';

describe('resolveColumnWidth', () => {
	it('keeps the saved width on a desktop, whatever the viewport', () => {
		expect(resolveColumnWidth(480, false, 390)).toBe(480);
	});

	it('caps a saved width that would overflow a phone screen', () => {
		expect(resolveColumnWidth(480, true, 390)).toBe(390 - PHONE_COLUMN_MARGIN);
		expect(resolveColumnWidth(480, true, 430)).toBe(430 - PHONE_COLUMN_MARGIN);
	});

	it('keeps a width that already fits on the phone', () => {
		expect(resolveColumnWidth(240, true, 430)).toBe(240);
	});

	it('falls back to the default width when the option is missing or invalid', () => {
		expect(resolveColumnWidth(Number.NaN, false, 1200)).toBe(DEFAULT_COLUMN_WIDTH);
		expect(resolveColumnWidth(0, true, 390)).toBe(DEFAULT_COLUMN_WIDTH);
	});
});
