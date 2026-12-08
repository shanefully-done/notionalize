import { TOUCH_RESIZE_HIT_WIDTH } from '../constants';

export type BarMode = 'move' | 'start' | 'end';

/**
 * Press target of a bar. A touch press on a bar narrower than both resize hit
 * areas starts a move: the handles overlap the whole bar, so it can't be resized.
 */
export function resolveBarMode(targetMode: BarMode, pointerType: string, barWidth: number): BarMode {
	if (pointerType !== 'touch' || targetMode === 'move') return targetMode;
	return barWidth < TOUCH_RESIZE_HIT_WIDTH * 2 ? 'move' : targetMode;
}
