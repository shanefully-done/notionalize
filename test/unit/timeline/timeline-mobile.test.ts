import { describe, expect, it } from 'vitest';
import { defaultSidebarCollapsed } from '../../../src/features/timeline/layout/defaultSidebarCollapsed';
import { resolveBarMode } from '../../../src/features/timeline/interactions/resolveBarMode';
import { touchPlacementStep } from '../../../src/features/timeline/interactions/touchPlacementStep';

describe('defaultSidebarCollapsed', () => {
	it('uses the collapse state saved in the view', () => {
		expect(defaultSidebarCollapsed(true, false)).toBe(true);
		expect(defaultSidebarCollapsed(false, true)).toBe(false);
	});

	it('collapses the list by default on a phone only', () => {
		expect(defaultSidebarCollapsed(undefined, true)).toBe(true);
		expect(defaultSidebarCollapsed(null, true)).toBe(true);
		expect(defaultSidebarCollapsed(undefined, false)).toBe(false);
	});
});

describe('resolveBarMode', () => {
	it('keeps a mouse press on the handle it started on', () => {
		expect(resolveBarMode('start', 'mouse', 6)).toBe('start');
		expect(resolveBarMode('end', 'mouse', 6)).toBe('end');
	});

	it('moves a touch press when the bar is narrower than both resize hit areas', () => {
		expect(resolveBarMode('start', 'touch', 6)).toBe('move');
		expect(resolveBarMode('end', 'touch', 47)).toBe('move');
	});

	it('resizes on touch when the bar leaves room for the hit areas', () => {
		expect(resolveBarMode('start', 'touch', 160)).toBe('start');
		expect(resolveBarMode('end', 'touch', 48)).toBe('end');
	});

	it('always moves a press on the bar body', () => {
		expect(resolveBarMode('move', 'touch', 160)).toBe('move');
	});
});

describe('touchPlacementStep', () => {
	it('opens the ghost at the snapped step on the first tap', () => {
		expect(touchPlacementStep(70, 24, null)).toEqual({ kind: 'show', left: 48 });
	});

	it('places the item on a tap inside the shown ghost', () => {
		expect(touchPlacementStep(52, 24, { left: 48, width: 24 })).toEqual({ kind: 'place', left: 48 });
		expect(touchPlacementStep(71, 24, { left: 48, width: 24 })).toEqual({ kind: 'place', left: 48 });
	});

	it('places at the ghost left edge, not under the finger', () => {
		const step = 24 * 56 * 15 / 1440;
		expect(touchPlacementStep(step * 4 + step * 3, step, { left: step * 4, width: step * 4 }))
			.toEqual({ kind: 'place', left: step * 4 });
	});

	it('moves the ghost on a tap elsewhere in the track', () => {
		expect(touchPlacementStep(100, 24, { left: 48, width: 24 })).toEqual({ kind: 'show', left: 96 });
		expect(touchPlacementStep(20, 24, { left: 48, width: 24 })).toEqual({ kind: 'show', left: 0 });
	});

	it('snaps to 15-minute steps in the hour zoom', () => {
		const step = 24 * 56 * 15 / 1440;
		expect(touchPlacementStep(step * 3 + 2, step, null)).toEqual({ kind: 'show', left: step * 3 });
	});
});
