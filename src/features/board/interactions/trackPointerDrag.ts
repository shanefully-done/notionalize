import { DRAG_THRESHOLD, LONG_PRESS_MS } from '../../../shared/constants';
import { swallowTouchTail } from '../../../shared/touch/swallowTouchTail';

export interface PointerDragHandlers {
	// Whether a press on this target may start a drag
	canStart: (evt: PointerEvent) => boolean;
	onStart: (evt: PointerEvent) => void;
	onMove: (evt: PointerEvent) => void;
	// evt is null when the drag was cancelled (Escape, pointercancel)
	onEnd: (evt: PointerEvent | null) => void;
	// Touch only: held LONG_PRESS_MS then released without moving (no drag)
	onLongPress?: (evt: PointerEvent) => void;
}

/**
 * Turns a press on the element into a drag: after a small move with a mouse or
 * pen, after a long press then a move with touch (so swipes keep scrolling the
 * board). A touch held without moving calls onLongPress on release instead;
 * the click that follows a drag or a long press is swallowed.
 */
export function trackPointerDrag(el: HTMLElement, handlers: PointerDragHandlers): void {
	// The element may live in a popout window
	const view = el.ownerDocument.defaultView ?? window;

	el.addEventListener('pointerdown', down => {
		if (down.button !== 0 || !handlers.canStart(down)) return;
		const isTouch = down.pointerType === 'touch';
		let last = down;
		let armed = !isTouch;
		// The touch long press elapsed: a move now drags, a release opens the menu
		let longPressed = false;
		let dragging = false;
		let timer = 0;

		const swallowAfterRelease = (touch: boolean) => {
			if (touch) swallowTouchTail(view);
			else swallowNextClick(view);
		};

		const begin = () => {
			dragging = true;
			handlers.onStart(last);
		};
		const cleanup = () => {
			window.clearTimeout(timer);
			window.removeEventListener('pointermove', onMove, true);
			window.removeEventListener('pointerup', onUp, true);
			window.removeEventListener('pointercancel', onCancel, true);
			window.removeEventListener('touchmove', onTouchMove, true);
			window.removeEventListener('keydown', onKeyDown, true);
			window.removeEventListener('contextmenu', onContextMenu, true);
		};
		const onMove = (evt: PointerEvent) => {
			if (evt.pointerId !== down.pointerId) return;
			last = evt;
			const moved = Math.hypot(evt.clientX - down.clientX, evt.clientY - down.clientY) > DRAG_THRESHOLD;
			if (!dragging) {
				// Touch moved before the long press: it is a scroll
				if (!armed && moved) cleanup();
				else if (armed && moved) begin();
				return;
			}
			evt.preventDefault();
			handlers.onMove(evt);
		};
		const onUp = (evt: PointerEvent) => {
			if (evt.pointerId !== down.pointerId) return;
			cleanup();
			if (dragging) {
				swallowAfterRelease(isTouch);
				handlers.onEnd(evt);
			} else if (longPressed) {
				swallowAfterRelease(isTouch);
				handlers.onLongPress?.(evt);
			}
		};
		const onCancel = () => {
			cleanup();
			if (dragging) handlers.onEnd(null);
		};
		// Once the long press elapsed, touch moves must not scroll
		const onTouchMove = (evt: TouchEvent) => {
			if (armed && isTouch) evt.preventDefault();
		};
		const onKeyDown = (evt: KeyboardEvent) => {
			if (evt.key !== 'Escape' || !dragging) return;
			evt.preventDefault();
			evt.stopPropagation();
			onCancel();
		};
		// The menu of a held card replaces the browser's own long-press menu
		const onContextMenu = (evt: MouseEvent) => {
			if (!isTouch) return;
			evt.preventDefault();
			evt.stopPropagation();
		};

		if (isTouch) {
			timer = window.setTimeout(() => {
				armed = true;
				longPressed = true;
			}, LONG_PRESS_MS);
		}
		window.addEventListener('pointermove', onMove, true);
		window.addEventListener('pointerup', onUp, true);
		window.addEventListener('pointercancel', onCancel, true);
		window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
		window.addEventListener('keydown', onKeyDown, true);
		window.addEventListener('contextmenu', onContextMenu, true);
	});
}

// A mouse drag must not open the note under its release: only the next click is
// swallowed, then the guard leaves the board alone.
function swallowNextClick(view: Window): void {
	const swallow = (evt: MouseEvent) => {
		evt.preventDefault();
		evt.stopPropagation();
	};
	view.addEventListener('click', swallow, { capture: true, once: true });
	window.setTimeout(() => view.removeEventListener('click', swallow, true), 0);
}
