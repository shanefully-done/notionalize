/**
 * Fits an image's longest edge into `maxEdge`, keeping the aspect ratio and
 * never upscaling: a phone photo is far larger than what iOS lets a canvas hold.
 */
export function fitImageSize(
	width: number,
	height: number,
	maxEdge: number
): { width: number; height: number } {
	const longest = Math.max(width, height);
	if (longest <= maxEdge) return { width, height };

	const scale = maxEdge / longest;
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
	};
}
