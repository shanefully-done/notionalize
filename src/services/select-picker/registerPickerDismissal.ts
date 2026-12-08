import { isInColorPalette } from '../colors/palette/isInColorPalette';

type PressEvent = 'pointerdown' | 'mousedown';

/**
 * Closes a picker on a press outside its panel, or on Escape. The dropdown
 * listens on mousedown so the feature's own mousedown handler runs first (it
 * toggles a click on the anchor cell); the bottom sheet on pointerdown, since
 * its touchstart handler prevents the synthesized mouse events. Returns the
 * cleanup, to run when the picker is dismissed.
 */
export function registerPickerDismissal(panel: HTMLElement, pressEvent: PressEvent, dismiss: () => void): () => void {
	const onPress = (ev: Event) => {
		const target = ev.target as Node | null;
		// A swatch of the open color palette sits outside the panel: keep the picker
		if (!target || panel.contains(target) || isInColorPalette(target)) return;
		dismiss();
	};
	const onKeyDown = (ev: KeyboardEvent) => {
		if (ev.key === 'Escape') dismiss();
	};
	activeDocument.addEventListener(pressEvent, onPress, true);
	activeDocument.addEventListener('keydown', onKeyDown, true);
	return () => {
		activeDocument.removeEventListener(pressEvent, onPress, true);
		activeDocument.removeEventListener('keydown', onKeyDown, true);
	};
}
