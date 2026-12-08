import { FileView } from 'obsidian';
import { Feature } from '../../core/Feature';
import { findFolderNote } from '../../utils/findFolderNote';
import { CLASSES, INLINE_TRIGGER_SELECTOR } from './constants';
import { hideDuplicateBreadcrumb } from './hideDuplicateBreadcrumb';
import { syncInlineBreadcrumb } from './syncInlineBreadcrumb';

// Clicking a breadcrumb segment opens its folder note; a folder note hides the segment repeating its title
export class BreadcrumbNavFeature extends Feature {
	private hideTimer: number | null = null;
	private inlineTimer: number | null = null;

	onload() {
		this.registerDomEvent(activeDocument, 'click', (evt: MouseEvent) => {
			this.handleBreadcrumbClick(evt);
		}, true);

		const update = () => {
			this.scheduleHideDuplicates();
			this.scheduleInlineBreadcrumb();
		};
		this.onLayoutReady(update);
		this.registerEvent(this.app.workspace.on('file-open', update));
		this.registerEvent(this.app.workspace.on('layout-change', update));
		this.registerEvent(this.app.vault.on('rename', update));

		this.observeInlineChanges();
	}

	// Show the hidden segments again (a pending pass would hide them back)
	onunload() {
		if (this.hideTimer !== null) window.clearTimeout(this.hideTimer);
		if (this.inlineTimer !== null) window.clearTimeout(this.inlineTimer);
		this.hideTimer = null;
		this.inlineTimer = null;
		activeDocument.querySelectorAll(`.${CLASSES.duplicate}`).forEach((el) => el.removeClass(CLASSES.duplicate));
		activeDocument.querySelectorAll(`.${CLASSES.inlineRow}`).forEach((el) => el.remove());
		this.app.workspace.iterateAllLeaves((leaf) => {
			leaf.view.containerEl.querySelectorAll(`.${CLASSES.inlineRow}`).forEach((el) => el.remove());
		});
	}

	// Renders or removes the in-note row when a title, an icon area or a view
	// header appears or leaves, and when the phone classes change on body
	private observeInlineChanges() {
		const childObserver = new MutationObserver((mutations) => {
			if (mutations.some((mutation) => this.touchesInlineNode(mutation))) this.scheduleInlineBreadcrumb();
		});
		childObserver.observe(activeDocument.body, { childList: true, subtree: true });
		this.register(() => childObserver.disconnect());

		const bodyObserver = new MutationObserver(() => this.scheduleInlineBreadcrumb());
		bodyObserver.observe(activeDocument.body, { attributes: true, attributeFilter: ['class'] });
		this.register(() => bodyObserver.disconnect());
	}

	private touchesInlineNode(mutation: MutationRecord): boolean {
		if (mutation.type !== 'childList') return false;
		return this.touchesNodes(mutation.addedNodes) || this.touchesNodes(mutation.removedNodes);
	}

	private touchesNodes(nodes: NodeList): boolean {
		for (let i = 0; i < nodes.length; i++) {
			const node = nodes[i];
			if (!node || !node.instanceOf(HTMLElement)) continue;
			if (node.matches(INLINE_TRIGGER_SELECTOR) || node.querySelector(INLINE_TRIGGER_SELECTOR)) return true;
		}
		return false;
	}

	// After Obsidian has rebuilt the view headers
	private scheduleHideDuplicates() {
		if (this.hideTimer !== null) window.clearTimeout(this.hideTimer);
		this.hideTimer = window.setTimeout(() => {
			this.hideTimer = null;
			this.app.workspace.iterateAllLeaves((leaf) => {
				if (!(leaf.view instanceof FileView)) return;
				const headerParent = leaf.view.containerEl.querySelector(`.${CLASSES.breadcrumbParent}`);
				const file = leaf.view.file;
				if (headerParent && file) hideDuplicateBreadcrumb(headerParent, file);
			});
		});
	}

	private scheduleInlineBreadcrumb() {
		if (this.inlineTimer !== null) return;
		this.inlineTimer = window.setTimeout(() => {
			this.inlineTimer = null;
			const isPhone = activeDocument.body.classList.contains('is-phone');
			this.app.workspace.iterateAllLeaves((leaf) => {
				if (leaf.view instanceof FileView) syncInlineBreadcrumb(leaf.view, isPhone);
			});
		}, 50);
	}

	private handleBreadcrumbClick(evt: MouseEvent) {
		const target = evt.target as HTMLElement;

		const breadcrumbItem = target.closest(`.${CLASSES.breadcrumb}`) as HTMLElement;
		if (!breadcrumbItem) return;

		const leaf = this.app.workspace.getLeaf(false);
		const file = leaf?.view instanceof FileView ? leaf.view.file : null;
		if (!file) return;

		// Determine which folder was clicked by matching breadcrumb index to file path segments
		const titleParent = breadcrumbItem.closest(`.${CLASSES.breadcrumbParent}`);
		if (!titleParent) return;

		const allBreadcrumbs = Array.from(titleParent.querySelectorAll(`.${CLASSES.breadcrumb}`));
		const index = allBreadcrumbs.indexOf(breadcrumbItem);
		if (index === -1) return;

		const parts = file.path.split('/');
		const folderPath = parts.slice(0, index + 1).join('/');
		const fileToOpen = findFolderNote(this.app, folderPath);

		if (fileToOpen) {
			evt.preventDefault();
			evt.stopPropagation();
			void this.app.workspace.getLeaf(false).openFile(fileToOpen);
		}
	}
}
