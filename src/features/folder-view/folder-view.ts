import { Platform } from 'obsidian';
import { Feature } from '../../core/Feature';
import { findFolderNote } from '../../utils/findFolderNote';
import { CLASSES } from './constants';
import { decideFolderClick } from './decideFolderClick';

// Clicking a folder in the file explorer opens its folder note; a folder
// without a note keeps Obsidian's native expand/collapse
export class FolderViewFeature extends Feature {
	onload() {
		this.registerDomEvent(activeDocument, 'click', (evt: MouseEvent) => {
			this.handleFolderClick(evt);
		}, true);
	}

	private handleFolderClick(evt: MouseEvent) {
		const target = evt.target as HTMLElement;

		const folderEl = target.closest(`.${CLASSES.navFolderTitle}`) as HTMLElement;
		if (!folderEl) return;

		const folderPath = folderEl.getAttribute('data-path');
		if (!folderPath) return;

		const fileToOpen = findFolderNote(this.app, folderPath);
		const action = decideFolderClick(
			target.closest(`.${CLASSES.collapseIcon}`) !== null,
			fileToOpen !== null,
			Platform.isMobileApp
		);
		if (!action.stopPropagation) return;

		// Only an opening folder note swallows the click: otherwise Obsidian
		// must still toggle the folder on the bubbling click it delegates
		evt.stopPropagation();

		if (fileToOpen) void this.app.workspace.getLeaf(false).openFile(fileToOpen);
		if (action.collapseDrawers) this.collapseDrawers();
	}

	// Closes the explorer drawers so the opened note is visible
	private collapseDrawers() {
		this.app.workspace.leftSplit.collapse();
		this.app.workspace.rightSplit.collapse();
	}
}
