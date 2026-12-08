import { DRAG_THRESHOLD, LONG_PRESS_MS } from '../../../shared/constants';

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

// A click synthesized after a drag or a long press arrives late on a phone
const CLICK_GUARD_MS = 300;
// Compatibility mouse events of the touch whose pointer was just released
const GUARDED_EVENTS = ['contextmenu', 'mousedown', 'mouseup', 'click'] as const;

/**
 * Turns a press on the element into a drag: after a small move with a mouse or
 * pen, after a long press then a move with touch (so swipes keep scrolling the
 * board). A touch held without moving calls onLongPress on release instead;
 * the click that follows a drag or a long press is swallowed.
 */
export function trackPointerDrag(el: HTMLElement, handlers: PointerDragHandlers): void {
	el.addEventListener('pointerdown', down => {
		if (down.button !== 0 || !handlers.canStart(down)) return;
		const isTouch = down.pointerType === 'touch';
		let last = down;
		let armed = !isTouch;
		// The touch long press elapsed: a move now drags, a release opens the menu
		let longPressed = false;
		let dragging = false;
		let timer = 0;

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
				swallowSyntheticEvents(isTouch);
				handlers.onEnd(evt);
			} else if (longPressed) {
				swallowSyntheticEvents(isTouch);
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

// The compatibility mouse events of a released touch (contextmenu,
// mousedown/mouseup/click) must not open the note or close the menu they open:
// they are ignored for CLICK_GUARD_MS after the release. A mouse drag only
// needs its click swallowed.
function swallowSyntheticEvents(touch: boolean): void {
	const types = touch ? GUARDED_EVENTS : ['click'];
	const swallow = (evt: MouseEvent) => {
		evt.preventDefault();
		evt.stopPropagation();
	};
	for (const type of types) window.addEventListener(type, swallow, true);
	window.setTimeout(() => {
		for (const type of types) window.removeEventListener(type, swallow, true);
	}, CLICK_GUARD_MS);
}
