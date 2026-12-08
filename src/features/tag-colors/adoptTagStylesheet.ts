// Stylesheet holding the editor hashtag rules, owned by one document
export interface TagStylesheet {
	update(css: string): void;
	remove(): void;
}

/**
 * Adopts a stylesheet in the document: a constructed stylesheet when the
 * document supports it (WebKit 16.4+), else a <style> element in its head.
 */
export function adoptTagStylesheet(doc: Document, css: string): TagStylesheet {
	return constructStylesheet(doc, css) ?? appendStyleElement(doc, css);
}

// Constructed stylesheets are missing before WebKit 16.4, where CSSStyleSheet throws
function constructStylesheet(doc: Document, css: string): TagStylesheet | null {
	if (!('adoptedStyleSheets' in doc)) return null;
	const Sheet = (doc.defaultView as (Window & { CSSStyleSheet?: typeof CSSStyleSheet }) | null)?.CSSStyleSheet;
	if (!Sheet) return null;
	try {
		const sheet = new Sheet();
		sheet.replaceSync(css);
		doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
		return {
			update(next) {
				sheet.replaceSync(next);
			},
			remove() {
				doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((adopted) => adopted !== sheet);
			},
		};
	} catch {
		return null;
	}
}

function appendStyleElement(doc: Document, css: string): TagStylesheet {
	const style = doc.createElement('style');
	style.textContent = css;
	doc.head.appendChild(style);
	return {
		update(next) {
			style.textContent = next;
		},
		remove() {
			style.remove();
		},
	};
}
