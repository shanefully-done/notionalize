import { CLASSES } from '../constants';
import { chipClass } from '../../../services/colors/constants';
import { getColor } from '../../../services/colors/getColor';

/**
 * Injects or updates the value chip before the [contenteditable] element inside a cell.
 * Removes the chip if value is empty. The cell carries `has-chip` while a chip is
 * shown: the CSS hiding the native editor behind it cannot rely on `:has()`
 * (WebKit before 15.4).
 */
export function updateChip(
	ce: HTMLElement | null,
	value: string,
	colorMap: Record<string, string>,
): void {
	if (!ce?.parentElement) return;
	const parent = ce.parentElement;
	const cell = ce.closest<HTMLElement>(`.${CLASSES.selectCell}, .${CLASSES.selectNoteProp}`);
	const chip = parent.querySelector<HTMLElement>(`.${CLASSES.chip}`);
	if (!value) {
		chip?.remove();
		cell?.classList.remove(CLASSES.hasChip);
		return;
	}
	if (cell) cell.classList.add(CLASSES.hasChip);
	const color = getColor(colorMap, value);
	const newClass = chipClass(color);
	if (chip) {
		if (chip.className !== newClass) chip.className = newClass;
		if (chip.textContent !== value) chip.textContent = value;
	} else {
		const el = createSpan();
		el.className = newClass;
		el.textContent = value;
		parent.insertBefore(el, ce);
	}
}
