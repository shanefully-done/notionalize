import { CLASSES } from '../constants';
import { touchPlacementStep } from './touchPlacementStep';

export interface RowPlacementOptions {
	track: HTMLElement;
	// Snap step (px): a day, or 15 minutes in the hour zoom
	stepWidth: number;
	// Ghost bar width (px): a day, or the default length of a timed item
	ghostWidth: number;
	label: string;
	// Date placed for an X offset (px) of the track
	xToDate: (x: number) => Date;
	onPlace: (date: Date, evt: MouseEvent) => void;
}

/**
 * Empty track (undated note or "new" row): a ghost bar follows the pointer,
 * snapped to steps, and a click places the item at the step under the cursor.
 * On touch the first tap opens the ghost and a tap inside it places the item at
 * the ghost's left edge (the snapped step), so a stray tap never creates a note.
 */
export function attachRowPlacement(o: RowPlacementOptions): void {
	const { track, stepWidth } = o;
	const ghost = track.createDiv({ cls: CLASSES.ghost });
	ghost.style.width = `${o.ghostWidth}px`;
	ghost.createSpan({ text: o.label });

	// Click events don't carry a reliable pointerType: remember the press that led to it
	let pointerType = 'mouse';

	const xAt = (evt: MouseEvent) => evt.clientX - track.getBoundingClientRect().left;

	const showGhost = (left: number) => {
		ghost.style.left = `${left}px`;
		ghost.addClass(CLASSES.isVisible);
	};

	track.addEventListener('pointerdown', (evt: PointerEvent) => { pointerType = evt.pointerType; });
	track.addEventListener('pointermove', (evt: PointerEvent) => {
		if (evt.pointerType === 'touch') return;
		ghost.style.left = `${Math.floor(xAt(evt) / stepWidth) * stepWidth}px`;
	});
	track.addEventListener('click', (evt: MouseEvent) => {
		const x = xAt(evt);
		if (pointerType !== 'touch') {
			o.onPlace(o.xToDate(x), evt);
			return;
		}
		const shown = ghost.hasClass(CLASSES.isVisible);
		const step = touchPlacementStep(x, stepWidth, shown
			? { left: parseFloat(ghost.style.left), width: o.ghostWidth }
			: null);
		if (step.kind === 'place') {
			ghost.removeClass(CLASSES.isVisible);
			o.onPlace(o.xToDate(step.left), evt);
			return;
		}
		showGhost(step.left);
	});
}
