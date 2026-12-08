import { describe, expect, it } from 'vitest';
import { shouldSwallow } from '../../../src/shared/touch/shouldSwallow';

describe('shouldSwallow', () => {
	it('swallows the events a touch synthesizes after a long press or a drag', () => {
		expect(shouldSwallow('contextmenu', 0)).toBe(true);
		expect(shouldSwallow('mousedown', 1)).toBe(true);
		expect(shouldSwallow('mouseup', 1)).toBe(true);
		expect(shouldSwallow('click', 1)).toBe(true);
	});

	it('lets a keyboard activation through', () => {
		expect(shouldSwallow('click', 0)).toBe(false);
	});

	it('leaves every other event alone', () => {
		expect(shouldSwallow('pointerdown', 0)).toBe(false);
		expect(shouldSwallow('keydown', 0)).toBe(false);
		expect(shouldSwallow('mouseover', 1)).toBe(false);
	});
});
