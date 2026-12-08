export type PlacementStep = { kind: 'show'; left: number } | { kind: 'place'; left: number };

/**
 * Two-step touch placement on an empty track: the first tap shows the ghost
 * at the snapped step, a tap inside the shown ghost places the item at the
 * ghost's left edge (the step it shows), and a tap elsewhere in the track
 * moves the ghost.
 */
export function touchPlacementStep(
	x: number,
	stepWidth: number,
	ghost: { left: number; width: number } | null,
): PlacementStep {
	const left = Math.floor(x / stepWidth) * stepWidth;
	if (ghost && x >= ghost.left && x < ghost.left + ghost.width) return { kind: 'place', left: ghost.left };
	return { kind: 'show', left };
}
