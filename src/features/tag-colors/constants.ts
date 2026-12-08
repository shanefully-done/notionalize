// Tag elements colored by the decorator (data-notion-color), no leading dot
export const CLASSES = {
	tag: 'tag',
	pill: 'multi-select-pill',
	pillContent: 'multi-select-pill-content',
	hashtag: 'cm-hashtag',
	// Transient anchor of the palette opened from the command
	paletteAnchor: 'notional-tag-palette-anchor',
} as const;

// Pills of the tags property in the properties panel
export const TAG_PILL_SELECTOR = '.metadata-property[data-property-key="tags"] .multi-select-pill';
// Every element the decorator colors
export const DECORATED_SELECTOR = `a.tag, ${TAG_PILL_SELECTOR}`;

// Colors auto tag colors generates from a tag name, in hash cycle order
export const AUTO_TAG_COLORS = [
	'gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red',
] as const;
export type AutoTagColor = typeof AUTO_TAG_COLORS[number];

// Marks a generated color in data-notion-color ("auto-gray"), so its opaque
// styling (styles/tag-colors.scss) never meets the palette's translucent one
export const AUTO_COLOR_PREFIX = 'auto-';
