/**
 * Fits an image's longest edge into `maxEdge`, keeping the aspect ratio and
 * never upscaling. `null` means no cap: a phone photo is far larger than what
 * iOS lets a canvas hold, while the desktop canvases take the full bitmap.
 */
export function fitImageSize(
	width: number,
	height: number,
	maxEdge: number | null
): { width: number; height: number } {
	if (maxEdge === null) return { width, height };
	const longest = Math.max(width, height);
	if (longest <= maxEdge) return { width, height };

	const scale = maxEdge / longest;
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
	};
}
