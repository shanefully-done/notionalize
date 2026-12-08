/**
 * True when a tap on the same element as the previous one comes within the
 * double-tap window. Computed once per tap, before the current tap is
 * recorded as the previous one.
 */
export function isDoubleTap(
	previous: HTMLElement | null,
	target: HTMLElement,
	previousTime: number,
	now: number,
	windowMs: number,
): boolean {
	return target === previous && now - previousTime < windowMs;
}
