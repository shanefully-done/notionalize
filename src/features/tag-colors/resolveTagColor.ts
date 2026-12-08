import { getColor } from '../../services/colors/getColor';
import { AUTO_COLOR_PREFIX } from './constants';
import { getAutoTagColor } from './getAutoTagColor';

/**
 * A tag's color: generated from its name while auto tag colors is on (marked
 * with AUTO_COLOR_PREFIX), else the stored map's, or null without one.
 */
export function resolveTagColor(tag: string, colorMap: Record<string, string>, auto: boolean): string | null {
	return auto ? AUTO_COLOR_PREFIX + getAutoTagColor(tag) : getColor(colorMap, tag);
}
