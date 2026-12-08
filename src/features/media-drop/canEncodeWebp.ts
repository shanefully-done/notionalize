import { WEBP_MIME } from './constants';
import { isWebpEncodable } from './isWebpEncodable';

let encodable: boolean | undefined;

/**
 * Whether this WebView can encode WebP, probed once: Safari silently returns a
 * PNG from `toDataURL('image/webp')` instead of failing.
 */
export function canEncodeWebp(): boolean {
	if (encodable === undefined) {
		const canvas = createEl('canvas');
		canvas.width = 1;
		canvas.height = 1;
		encodable = isWebpEncodable(canvas.toDataURL(WEBP_MIME));
	}
	return encodable;
}
