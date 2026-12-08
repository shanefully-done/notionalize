import { FileView, TFile } from 'obsidian';
import { CLASSES } from './constants';
import { folderSegments } from './folderSegments';
import { hideDuplicateBreadcrumb } from './hideDuplicateBreadcrumb';

// On a phone with the inline title shown, Obsidian hides the whole view header.
// The same breadcrumb then moves inside the note, above the title, so its
// folders stay reachable. Outside that case the row is removed.
export function syncInlineBreadcrumb(view: FileView, isPhone: boolean): void {
	const file = view.file;
	const segments = file ? folderSegments(file.path) : [];
	const titleEl = view.containerEl.querySelector<HTMLElement>(`.${CLASSES.inlineTitle}`);
	const existing = view.containerEl.querySelector<HTMLElement>(`.${CLASSES.inlineRow}`);

	if (!isPhone || !file || segments.length === 0 || !titleEl || !isHeaderHidden(view)) {
		existing?.remove();
		return;
	}

	const container = titleEl.parentElement;
	if (!container) return;

	const row = existing ?? container.createDiv({ cls: `${CLASSES.inlineRow} ${CLASSES.breadcrumbParent}` });
	if (row.dataset.notionalPath !== file.path) fillRow(row, file, segments);

	// Before the icons' area when IconsFeature added one, else right above the title
	const area = container.querySelector<HTMLElement>(`:scope > .${CLASSES.iconArea}`);
	const before = area ?? titleEl;
	if (row.nextElementSibling !== before) container.insertBefore(row, before);

	hideDuplicateBreadcrumb(row, file);
}

// The phone setting "Show inline title" hides the header title container
function isHeaderHidden(view: FileView): boolean {
	const header = view.containerEl.querySelector<HTMLElement>(`.${CLASSES.titleContainer}`);
	return header !== null && getComputedStyle(header).display === 'none';
}

// One segment per folder from the vault root, each followed by its separator
// like Obsidian's header (segment indexes must match the file path segments)
function fillRow(row: HTMLElement, file: TFile, segments: string[]): void {
	row.empty();
	row.dataset.notionalPath = file.path;
	for (const name of segments) {
		row.createSpan({ cls: CLASSES.breadcrumb, text: name });
		row.createSpan({ cls: CLASSES.breadcrumbSeparator, text: '/' });
	}
}
