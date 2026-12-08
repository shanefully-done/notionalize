import { DRAG_THRESHOLD, LONG_PRESS_MS } from '../../../shared/constants';
import { guardTouchSynthesis } from './guardTouchSynthesis';

export interface LongPressOptions {
	// Entry menu: a right-click, or a touch press held LONG_PRESS_MS without moving
	onMenu: (evt: MouseEvent) => void;
	// A tap or a mouse click, after the click that follows a long press was swallowed
	onClick: (evt: MouseEvent) => void;
}

/**
 * Menu of a list title by touch and by mouse: a finger held LONG_PRESS_MS
 * opens the menu, moving over DRAG_THRESHOLD scrolls instead. The events the
 * browser synthesizes after the touch (contextmenu, mouse events, click) are
 * swallowed so the menu stays open and the note doesn't also open.
 */
export function attachLongPress(el: HTMLElement, o: LongPressOptions): void {
	// The title may live in a popout window
	const view = el.ownerDocument.defaultView ?? window;
	let timer = 0;
	let pointerId = -1;
	let startX = 0;
	let startY = 0;
	let tracking = false;
	let armed = false;
	let suppressSynthetic = false;
	let menuOpened = false;

	const stop = () => {
		window.clearTimeout(timer);
		timer = 0;
		tracking = false;
		armed = false;
		pointerId = -1;
		view.removeEventListener('pointermove', onMove);
		view.removeEventListener('pointerup', onUp);
		view.removeEventListener('pointercancel', onCancel);
	};

	const onMove = (evt: PointerEvent) => {
		if (evt.pointerId !== pointerId) return;
		if (Math.max(Math.abs(evt.clientX - startX), Math.abs(evt.clientY - startY)) <= DRAG_THRESHOLD) return;
		// The finger pans the view instead of pressing the title
		suppressSynthetic = false;
		stop();
	};

	const onUp = (evt: PointerEvent) => {
		if (evt.pointerId !== pointerId) return;
		const open = armed || menuOpened;
		stop();
		if (open) {
			evt.preventDefault();
			evt.stopPropagation();
			openMenu(evt);
		}
	};

	const onCancel = (evt: PointerEvent) => {
		if (evt.pointerId !== pointerId) return;
		suppressSynthetic = false;
		stop();
	};

	// Opens the menu once per touch; the rest of its synthesized events are swallowed
	const openMenu = (evt: MouseEvent) => {
		if (menuOpened) return;
		menuOpened = true;
		suppressSynthetic = true;
		guardTouchSynthesis(el);
		o.onMenu(evt);
	};

	el.addEventListener('pointerdown', (evt: PointerEvent) => {
		if (tracking) return;
		// A new press ends the previous touch's synthesized sequence
		suppressSynthetic = false;
		menuOpened = false;
		if (evt.button !== 0) return;
		// Mouse keeps the context menu
		if (evt.pointerType !== 'touch') return;
		tracking = true;
		armed = false;
		pointerId = evt.pointerId;
		startX = evt.clientX;
		startY = evt.clientY;
		view.addEventListener('pointermove', onMove);
		view.addEventListener('pointerup', onUp);
		view.addEventListener('pointercancel', onCancel);
		timer = window.setTimeout(() => {
			timer = 0;
			if (!tracking) return;
			if (!el.isConnected) { stop(); return; }
			armed = true;
		}, LONG_PRESS_MS);
	});

	el.addEventListener('contextmenu', (evt: MouseEvent) => {
		if (!tracking && !menuOpened) { o.onMenu(evt); return; }
		// Android delivers a contextmenu during a long press: open the menu here and
		// keep the compatibility mouse events and click from closing it
		evt.preventDefault();
		evt.stopPropagation();
		openMenu(evt);
	});

	el.addEventListener('click', (evt: MouseEvent) => {
		if (suppressSynthetic) {
			evt.preventDefault();
			evt.stopImmediatePropagation();
			return;
		}
		o.onClick(evt);
	});
}
