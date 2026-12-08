import { WEBP_MIME } from './constants';

/** A WebP data URL from the probe means the WebView has a working WebP encoder. */
export function isWebpEncodable(probeDataUrl: string): boolean {
	return probeDataUrl.startsWith(`data:${WEBP_MIME}`);
}
