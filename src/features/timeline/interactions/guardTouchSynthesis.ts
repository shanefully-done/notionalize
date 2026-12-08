// Mouse events and the click a touch synthesizes after a long press, in the order they may arrive
const SYNTHETIC_EVENTS = ['mousedown', 'mouseup', 'click', 'contextmenu'] as const;
// A guard never outlives the input sequence it was armed for
const GUARD_MS = 2000;

/**
 * Swallows the mouse events and click a touch synthesizes after a long press
 * opened a menu, so they can't close the menu or activate the item under the
 * finger. A real tap on a menu item starts with a pointerdown, which ends the
 * guard; so does the next press anywhere, or GUARD_MS. Keyboard activation
 * (a click with detail 0) is let through.
 */
export function guardTouchSynthesis(el: HTMLElement): void {
	const view = el.ownerDocument.defaultView;
	if (!view) return;
	let timeout = 0;
	let disarmed = false;

	const disarm = () => {
		if (disarmed) return;
		disarmed = true;
		window.clearTimeout(timeout);
		for (const type of SYNTHETIC_EVENTS) view.removeEventListener(type, swallow, true);
		view.removeEventListener('pointerdown', disarm, true);
	};

	const swallow = (evt: Event) => {
		if (evt.type === 'click' && (evt as MouseEvent).detail === 0) return;
		evt.preventDefault();
		evt.stopImmediatePropagation();
	};

	for (const type of SYNTHETIC_EVENTS) view.addEventListener(type, swallow, true);
	view.addEventListener('pointerdown', disarm, true);
	timeout = window.setTimeout(disarm, GUARD_MS);
}
