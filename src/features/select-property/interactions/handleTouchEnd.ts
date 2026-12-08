import { ATTRS, CLASSES, SELECTORS, TIMINGS } from '../constants';
import { isMobile } from '../../../utils/isMobile';
import { isInColorPalette } from '../../../services/colors/palette/isInColorPalette';
import { isValidSelectNoteProp } from '../render/isValidSelectNoteProp';
import { fmKey as toFmKey } from '../../../services/select-picker/seeds/fmKey';
import { isDoubleTap } from './isDoubleTap';
import type { InteractionDeps } from '../types';

/**
 * Mobile: a tap on a select cell or note property opens the bottom sheet once a
 * second tap can no longer be a double tap, a double tap starts the inline edit.
 * Dismissing on a tap elsewhere belongs to the picker service.
 */
export function handleTouchEnd(e: TouchEvent, deps: InteractionDeps): void {
	const { app, picker, ui, state, enterInlineEdit } = deps;
	if (!isMobile()) return;

	const target = e.target as HTMLElement;

	// Taps inside active pickers: let them through
	if (ui.activeModal?.contains(target) || isInColorPalette(target)) return;

	const td = state.touchStartEl;
	const wasMoved = state.touchMoved;
	state.touchStartEl = null;
	state.touchMoved = false;

	if (wasMoved) return;

	// A tap outside a cell cancels a sheet waiting for its double-tap window
	if (!td) {
		if (ui.modalTimer !== null) { window.clearTimeout(ui.modalTimer); ui.modalTimer = null; }
		ui.activeTd = null;
		return;
	}

	const now = Date.now();
	const doubleTap = isDoubleTap(state.lastClickTd, td, state.lastClickTime, now, TIMINGS.doubleTapMs);
	state.lastClickTime = now;
	state.lastClickTd = td;

	const isSelectCell = td.classList.contains(CLASSES.selectCell);

	if (isSelectCell) {
		const rawProp = td.getAttribute(ATTRS.property) ?? '';
		const fmKeyStr = toFmKey(rawProp);
		const sourcePath = td.getAttribute(ATTRS.sourcePath) ?? '';

		const wasSameTd = td === ui.activeTd;

		if (doubleTap) {
			e.preventDefault();
			if (ui.modalTimer !== null) { window.clearTimeout(ui.modalTimer); ui.modalTimer = null; }
			ui.activeTd = null;
			state.preventNextClick = true;
			enterInlineEdit(td);
			return;
		}

		if (wasSameTd || !rawProp || !sourcePath) return;

		e.preventDefault();
		td.querySelector<HTMLElement>(SELECTORS.contentEditable)?.blur();
		ui.activeTd = td;

		// The sheet waits out the double-tap window: opened sooner, the second
		// tap of a double tap would land on its backdrop instead of editing
		if (ui.modalTimer !== null) window.clearTimeout(ui.modalTimer);
		ui.modalTimer = window.setTimeout(() => {
			ui.modalTimer = null;
			if (!td.classList.contains(CLASSES.isEditing)) {
				picker.show(td, fmKeyStr, sourcePath, 'base');
			}
		}, TIMINGS.doubleTapMs);
		return;
	}

	const noteProp = td.classList.contains(CLASSES.selectNoteProp) ? td : null;
	if (noteProp) {
		if (!isValidSelectNoteProp(app, noteProp)) return;
		if (!target.closest(`.${CLASSES.metadataPropertyValue}`)) return;

		const propKey = noteProp.getAttribute(ATTRS.propertyKey) ?? '';
		if (!propKey) return;

		e.preventDefault();

		if (doubleTap) {
			if (ui.modalTimer !== null) { window.clearTimeout(ui.modalTimer); ui.modalTimer = null; }
			ui.activeTd = null;
			state.preventNextClick = true;
			enterInlineEdit(noteProp);
			return;
		}

		if (noteProp === ui.activeTd) return;

		noteProp.querySelector<HTMLElement>(SELECTORS.contentEditable)?.blur();
		ui.activeTd = noteProp;

		const activeFile = app.workspace.getActiveFile();
		if (!activeFile) return;

		if (ui.modalTimer !== null) window.clearTimeout(ui.modalTimer);
		ui.modalTimer = window.setTimeout(() => {
			ui.modalTimer = null;
			if (!noteProp.classList.contains(CLASSES.isEditing)) {
				picker.show(noteProp, propKey, activeFile.path, 'note');
			}
		}, TIMINGS.doubleTapMs);
	}
}
