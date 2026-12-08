import { AUTO_TAG_COLORS } from './constants';
import type { AutoTagColor } from './constants';

/**
 * Color generated for a tag by auto tag colors: FNV-1a over the tag key
 * (lowercased, without '#') cycles through the 9 names, so a tag gets the
 * same color on every device and across restarts.
 */
export function getAutoTagColor(tag: string): AutoTagColor {
	const key = tag.toLowerCase().replace(/^#/, '');
	let hash = 0x811c9dc5;
	for (let i = 0; i < key.length; i++) {
		hash ^= key.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return AUTO_TAG_COLORS[(hash >>> 0) % AUTO_TAG_COLORS.length]!;
}
