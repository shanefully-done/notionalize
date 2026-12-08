import { describe, expect, it } from 'vitest';
import { isDoubleTap } from '../../../src/features/select-property/interactions/isDoubleTap';

// The decision only compares element identity and times: plain objects stand in for elements
const asEl = (id: string) => ({ id }) as unknown as HTMLElement;

describe('isDoubleTap', () => {
	it('accepts a second tap on the same element inside the window', () => {
		const cell = asEl('cell');
		expect(isDoubleTap(cell, cell, 1000, 1200, 350)).toBe(true);
	});

	it('rejects a second tap after the window', () => {
		const cell = asEl('cell');
		expect(isDoubleTap(cell, cell, 1000, 1350, 350)).toBe(false);
	});

	it('rejects a first tap, when no element was recorded yet', () => {
		expect(isDoubleTap(null, asEl('cell'), 0, 1000, 350)).toBe(false);
	});

	it('rejects a tap on another element', () => {
		expect(isDoubleTap(asEl('a'), asEl('b'), 1000, 1100, 350)).toBe(false);
	});
});
