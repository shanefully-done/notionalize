import { DEFAULT_COLUMN_WIDTH, PHONE_COLUMN_MARGIN } from '../constants';

/**
 * Column width in px: the saved option (the default when it is missing), capped
 * on a phone so a width saved on a desktop cannot overflow the screen.
 */
export function resolveColumnWidth(savedWidth: number, isPhone: boolean, viewportWidth: number): number {
	const width = Number.isFinite(savedWidth) && savedWidth > 0 ? savedWidth : DEFAULT_COLUMN_WIDTH;
	return isPhone ? Math.min(width, viewportWidth - PHONE_COLUMN_MARGIN) : width;
}
