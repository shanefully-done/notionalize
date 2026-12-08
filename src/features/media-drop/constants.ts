export const MEDIA_EXTENSIONS = new Set([
	'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'heic', 'heif',
	'mp4', 'webm', 'mov', 'avi',
	'mp3', 'wav', 'flac', 'ogg',
	'pdf', 'doc', 'docx', 'xls', 'xlsx',
]);

export const CONVERTIBLE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'heic', 'heif']);

export const HEIC_EXTENSIONS = new Set(['heic', 'heif']);

export const WEBP_MIME = 'image/webp';

export const DEFAULT_WEBP_QUALITY = 80;

// Longest edge of an image converted on a phone or tablet: above it iOS's canvas limit is in reach
export const MAX_IMAGE_EDGE_PX = 2048;
