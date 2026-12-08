import { AUTO_COLOR_PREFIX } from '../../services/colors/constants';

// Editor hashtags carry "cm-tag-<tag>" with only ASCII letters, digits and '-' kept
function editorClass(tag: string): string {
	return `cm-tag-${tag.replace(/[^A-Za-z0-9-]/g, '')}`;
}

// Declarations coloring an editor hashtag: the palette's translucent look, or
// the opaque text and background of the generated auto tag colors
function lookOf(color: string): string {
	if (color.startsWith(AUTO_COLOR_PREFIX)) {
		const name = color.slice(AUTO_COLOR_PREFIX.length);
		return ` background-color: var(--notional-auto-tag-${name}-bg);`
			+ ` color: var(--notional-auto-tag-${name}-text);`;
	}
	return ` background-color: rgba(var(--notional-${color}-rgb), 0.15);`
		+ ` color: rgb(var(--notional-${color}-rgb));`;
}

/**
 * Rules coloring the editor (live preview / source) hashtags, which are
 * re-rendered too often to decorate: one rule per colored value, matched
 * case-insensitively on the CodeMirror tag class. Same look as the other tags.
 */
export function buildTagStylesheet(colorMap: Record<string, string>): string {
	return Object.entries(colorMap)
		.filter(([tag]) => editorClass(tag) !== 'cm-tag-')
		.map(([tag, color]) => `.cm-hashtag[class~="${CSS.escape(editorClass(tag))}" i] {${lookOf(color)} }`)
		.join('\n');
}
