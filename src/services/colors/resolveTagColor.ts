import { AUTO_COLOR_PREFIX } from './constants';
import { getAutoTagColor } from './getAutoTagColor';
import { getColor } from './getColor';

/**
 * A tag's color: the one picked for it (stored map) first, else generated
 * from its name while auto tag colors is on (marked with AUTO_COLOR_PREFIX),
 * or null when neither applies.
 */
export function resolveTagColor(tag: string, colorMap: Record<string, string>, auto: boolean): string | null {
	const manual = getColor(colorMap, tag);
	if (manual) return manual;
	return auto ? AUTO_COLOR_PREFIX + getAutoTagColor(tag) : null;
}
