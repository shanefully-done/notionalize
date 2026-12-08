import { describe, expect, it } from 'vitest';
import { adoptTagStylesheet } from '../../../src/features/tag-colors/adoptTagStylesheet';

class FakeStyleSheet {
	css = '';
	replaceSync(css: string): void {
		this.css = css;
	}
}

function makeConstructedDoc() {
	return {
		adoptedStyleSheets: [] as FakeStyleSheet[],
		defaultView: { CSSStyleSheet: FakeStyleSheet },
	} as unknown as Document & { adoptedStyleSheets: FakeStyleSheet[] };
}

function makeStyleDoc() {
	const styles: { textContent: string; remove: () => void }[] = [];
	const head = {
		appendChild(el: { textContent: string; remove: () => void }) {
			styles.push(el);
		},
	};
	const doc = {
		head,
		createElement: () => {
			const style = {
				textContent: '',
				remove() {
					const index = styles.indexOf(style);
					if (index !== -1) styles.splice(index, 1);
				},
			};
			return style;
		},
	};
	return { doc: doc as unknown as Document, styles };
}

describe('adoptTagStylesheet', () => {
	it('adopts a constructed stylesheet when the document supports it', () => {
		const doc = makeConstructedDoc();
		const sheet = adoptTagStylesheet(doc, 'a { color: red; }');

		expect(doc.adoptedStyleSheets).toHaveLength(1);
		expect(doc.adoptedStyleSheets[0]?.css).toBe('a { color: red; }');

		sheet.update('a { color: blue; }');
		expect(doc.adoptedStyleSheets[0]?.css).toBe('a { color: blue; }');

		sheet.remove();
		expect(doc.adoptedStyleSheets).toHaveLength(0);
	});

	it('falls back to a <style> element in the head without adoptedStyleSheets', () => {
		const { doc, styles } = makeStyleDoc();
		const sheet = adoptTagStylesheet(doc, 'a { color: red; }');

		expect(styles).toHaveLength(1);
		expect(styles[0]?.textContent).toBe('a { color: red; }');

		sheet.update('a { color: blue; }');
		expect(styles[0]?.textContent).toBe('a { color: blue; }');

		sheet.remove();
		expect(styles).toHaveLength(0);
	});
});
