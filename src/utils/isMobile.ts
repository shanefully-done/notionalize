import { Platform } from 'obsidian';

// Below this width, a touch screen gets the mobile pickers (bottom sheets)
const MOBILE_BREAKPOINT_PX = 768;

/**
 * A phone in any orientation, or a touch screen narrower than 768 px: pickers
 * open as bottom sheets. Tablets (touch, not a phone, 768 px or wider) get the
 * dropdown.
 */
export function isMobile(): boolean {
	return navigator.maxTouchPoints > 0 && (Platform.isPhone || window.innerWidth < MOBILE_BREAKPOINT_PX);
}
