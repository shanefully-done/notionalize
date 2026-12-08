import { Menu } from 'obsidian';
import type { App, TFile } from 'obsidian';

export interface EntryMenuOptions {
	app: App;
	file: TFile;
	// View id given to the `file-menu` event (other plugins' items)
	source: string;
	onRename: () => void;
	// Notes deleted by "Delete": the selection when the note is part of it
	deleteCount: number;
	onDelete: () => void;
	// View selection the note can be toggled in (touch has no Shift/Mod-click):
	// shows "Select"/"Deselect" before Rename
	selectable?: { selected: boolean; onToggle: () => void };
}

/**
 * Menu of a note in a view listing notes (board card, timeline entry): open
 * actions, select (when the view offers it), rename, delete (the whole
 * selection when the note is in it), then the items other plugins add to file
 * menus. Opened by right-click, or by a long press on a touch screen.
 */
export function showEntryMenu(evt: MouseEvent, o: EntryMenuOptions): void {
	const menu = new Menu();
	menu.addItem(item => item
		.setTitle('Open in new tab')
		.setIcon('file-plus')
		.setSection('open')
		.onClick(() => void o.app.workspace.openLinkText(o.file.path, '', 'tab')));
	menu.addItem(item => item
		.setTitle('Open to the right')
		.setIcon('separator-vertical')
		.setSection('open')
		.onClick(() => void o.app.workspace.openLinkText(o.file.path, '', 'split')));
	const selectable = o.selectable;
	if (selectable) {
		menu.addItem(item => item
			.setTitle(selectable.selected ? 'Deselect' : 'Select')
			.setIcon(selectable.selected ? 'check-square' : 'square')
			.setSection('action')
			.onClick(selectable.onToggle));
	}
	menu.addItem(item => item
		.setTitle('Rename')
		.setIcon('pencil')
		.setSection('action')
		.onClick(o.onRename));
	menu.addItem(item => item
		.setTitle(o.deleteCount > 1 ? `Delete ${o.deleteCount} notes` : 'Delete')
		.setIcon('trash-2')
		.setSection('danger')
		.setWarning(true)
		.onClick(o.onDelete));
	o.app.workspace.trigger('file-menu', menu, o.file, o.source);
	menu.showAtMouseEvent(evt);
}
