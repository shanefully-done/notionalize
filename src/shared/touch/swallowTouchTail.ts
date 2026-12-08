import { TOUCH_TAIL_MAX_MS } from '../constants';
import { TOUCH_TAIL_EVENTS } from './constants';
import { shouldSwallow } from './shouldSwallow';

/**
 * Swallows what a touch synthesizes after it opened a menu or ended a drag: its
 * contextmenu, compatibility mouse events and click, at window capture, so they
 * can't close the menu or activate what is under the finger. A keyboard click
 * passes. The guard is armed at the release and ends on the next pointerdown, or
 * after TOUCH_TAIL_MAX_MS when no press follows; returns its disarm function.
 */
export function swallowTouchTail(view: Window): () => void {
	let timeout = 0;
	let disarmed = false;

	const swallow = (evt: Event) => {
		const detail = evt.type === 'click' ? (evt as MouseEvent).detail : -1;
		if (!shouldSwallow(evt.type, detail)) return;
		evt.preventDefault();
		evt.stopImmediatePropagation();
	};

	const disarm = () => {
		if (disarmed) return;
		disarmed = true;
		window.clearTimeout(timeout);
		for (const type of TOUCH_TAIL_EVENTS) view.removeEventListener(type, swallow, true);
		view.removeEventListener('pointerdown', disarm, true);
	};

	for (const type of TOUCH_TAIL_EVENTS) view.addEventListener(type, swallow, true);
	view.addEventListener('pointerdown', disarm, true);
	timeout = window.setTimeout(disarm, TOUCH_TAIL_MAX_MS);
	return disarm;
}
