export type PlacementStep = { kind: 'show'; left: number } | { kind: 'place' };

/**
 * Two-step touch placement on an empty track: the first tap shows the ghost
 * at the snapped step, a tap inside the shown ghost places the item there and
 * a tap elsewhere in the track moves the ghost.
 */
export function touchPlacementStep(
	x: number,
	stepWidth: number,
	ghost: { left: number; width: number } | null,
): PlacementStep {
	const left = Math.floor(x / stepWidth) * stepWidth;
	if (ghost && x >= ghost.left && x < ghost.left + ghost.width) return { kind: 'place' };
	return { kind: 'show', left };
}
