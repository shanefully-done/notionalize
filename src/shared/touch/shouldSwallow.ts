import { TOUCH_TAIL_EVENTS } from './constants';

const SWALLOWED = new Set<string>(TOUCH_TAIL_EVENTS);

/**
 * Whether a guard must swallow an event a touch synthesized: its contextmenu,
 * mouse events and click, but not a keyboard activation (a click with detail 0)
 * or any event that is no part of that tail.
 */
export function shouldSwallow(type: string, detail: number): boolean {
	if (!SWALLOWED.has(type)) return false;
	return type !== 'click' || detail !== 0;
}
