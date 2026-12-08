import { CLASSES } from '../constants';

/** Reflects the selected note paths on bars, rows, the toolbar hint and its Delete button. */
export function applySelection(root: HTMLElement, selection: Set<string>): void {
	root.querySelectorAll<HTMLElement>(`.${CLASSES.bar}[data-path], .${CLASSES.row}[data-path]`).forEach(el => {
		el.toggleClass(CLASSES.isSelected, selection.has(el.dataset.path ?? ''));
	});
	const count = selection.size;
	const hint = root.querySelector<HTMLElement>(`.${CLASSES.selectionHint}`);
	if (hint) {
		hint.empty();
		if (count) {
			hint.createSpan({ text: `${count} selected` });
			hint.createSpan({ cls: CLASSES.selectionHintShortcut, text: ' · ⌫ to delete' });
		}
		hint.toggleClass(CLASSES.isVisible, count > 0);
	}
	// Touch has no keyboard: the toolbar button is the way to delete a selection
	root.querySelector<HTMLElement>(`.${CLASSES.toolbarDelete}`)?.toggleClass(CLASSES.isVisible, count > 0);
}
