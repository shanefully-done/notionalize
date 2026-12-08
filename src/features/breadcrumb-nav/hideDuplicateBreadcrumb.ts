import { TFile } from 'obsidian';
import { CLASSES } from './constants';

// Folder note (`X/X.md`, `X/X.base`): the last breadcrumb repeats the title.
// Hidden with its separator rather than removed, so breadcrumb indexes keep
// matching the file path segments (see handleBreadcrumbClick). Takes the
// breadcrumb container so the view header and the inline row share it.
export function hideDuplicateBreadcrumb(container: Element, file: TFile) {
	container.querySelectorAll(`.${CLASSES.duplicate}`).forEach((el) => el.removeClass(CLASSES.duplicate));
	if (file.parent?.name !== file.basename) return;

	const lastBreadcrumb = Array.from(container.querySelectorAll(`.${CLASSES.breadcrumb}`)).pop();
	lastBreadcrumb?.addClass(CLASSES.duplicate);
	lastBreadcrumb?.nextElementSibling?.addClass(CLASSES.duplicate);
}
