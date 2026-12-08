// What a click on a folder name does: open its folder note, or leave the
// click to Obsidian's native expand/collapse. Drawers are closed only when a
// note opens in the mobile app, where the explorer is a drawer.
export interface FolderClickAction {
	openNote: boolean;
	stopPropagation: boolean;
	collapseDrawers: boolean;
}

export function decideFolderClick(hasChevronTarget: boolean, hasFolderNote: boolean, isMobileApp: boolean): FolderClickAction {
	if (hasChevronTarget || !hasFolderNote) {
		return { openNote: false, stopPropagation: false, collapseDrawers: false };
	}
	return { openNote: true, stopPropagation: true, collapseDrawers: isMobileApp };
}
