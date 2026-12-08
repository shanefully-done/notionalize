// =============================================================================
// TAG COLORS FEATURE - Notion colors on tags (shared with selects and board)
// =============================================================================

import { Menu } from 'obsidian';
import { Feature } from '../../core/Feature';
import { ATTRS } from '../../services/colors/constants';
import { openColorPalette } from '../../services/colors/palette/openColorPalette';
import { DRAG_THRESHOLD, LONG_PRESS_MS } from '../../shared/constants';
import { swallowTouchTail } from '../../shared/touch/swallowTouchTail';
import { adoptTagStylesheet } from './adoptTagStylesheet';
import type { TagStylesheet } from './adoptTagStylesheet';
import { buildTagStylesheet } from './buildTagStylesheet';
import { CLASSES, DECORATED_SELECTOR } from './constants';
import { decorateTags } from './decorateTags';
import { findTagElement } from './findTagElement';
import { readTagName } from './readTagName';
import { readVaultTagNames } from './readVaultTagNames';
import { TagSuggestModal } from './TagSuggestModal';

// What the feature adds to one window (main or popout)
interface WindowState {
	// Editor hashtag rules in that window: a constructed stylesheet where the
	// document supports it, else a <style> element in its head
	sheet: TagStylesheet;
	observer: MutationObserver;
}

export class TagColorsFeature extends Feature {
	private readonly colors = this.ctx.services.colors;
	private windows = new Map<Document, WindowState>();
	private longPressTimer: number | null = null;
	private longPressStart: { x: number; y: number } | null = null;
	// When a long press opened the menu, the contextmenu some devices still send is skipped
	private suppressContextMenuAt = 0;
	// The long press opened a menu: from the release, its synthesized events are swallowed
	private tailPending = false;
	private disarmTail: (() => void) | null = null;

	onload() {
		this.attach(activeDocument);
		// Popouts already open, then the ones opened later
		this.app.workspace.iterateAllLeaves(leaf => this.attach(leaf.view.containerEl.doc));
		this.registerEvent(this.app.workspace.on('window-open', win => this.attach(win.doc)));
		this.registerEvent(this.app.workspace.on('window-close', win => this.detach(win.doc)));
		this.register(this.colors.onChange(() => this.refresh()));
		// Auto colors cover every vault tag: a tag created meanwhile needs its editor rule
		this.registerEvent(this.app.metadataCache.on('changed', () => {
			if (this.auto()) this.updateStylesheets();
		}));

		this.plugin.addCommand({
			id: 'set-tag-color',
			name: 'Set tag color',
			callback: () => new TagSuggestModal(this.app, this.colors, tag => this.pickFromCenter(tag)).open(),
		});
	}

	onunload() {
		this.cancelLongPress();
		this.disarmTail?.();
		this.disarmTail = null;
		[...this.windows.keys()].forEach(doc => this.detach(doc));
		activeDocument.querySelectorAll(`.${CLASSES.paletteAnchor}`).forEach(el => el.remove());
	}

	// Generated colors are the fallback: a picked color always wins (ColorStore.tagColor)
	private auto(): boolean {
		return this.ctx.settings.get().autoTagColors;
	}

	// Colors the tags of a window and keeps them colored
	private attach(doc: Document): void {
		if (this.windows.has(doc)) return;
		const sheet = adoptTagStylesheet(doc, this.tagStylesheet());
		const observer = new MutationObserver(mutations => this.onMutations(mutations));
		observer.observe(doc.body, { childList: true, subtree: true });
		this.windows.set(doc, { sheet, observer });
		decorateTags(doc.body, this.colors);
		this.registerDomEvent(doc, 'contextmenu', evt => this.onContextMenu(evt), true);
		this.registerDomEvent(doc, 'pointerdown', evt => this.onPointerDown(evt), true);
		this.registerDomEvent(doc, 'pointermove', evt => this.onPointerMove(evt), true);
		this.registerDomEvent(doc, 'pointerup', evt => this.onPointerEnd(evt, doc), true);
		this.registerDomEvent(doc, 'pointercancel', evt => this.onPointerEnd(evt, doc), true);
	}

	// Tags of a window back to their native look
	private detach(doc: Document): void {
		const state = this.windows.get(doc);
		if (!state) return;
		this.cancelLongPress();
		this.tailPending = false;
		this.disarmTail?.();
		this.disarmTail = null;
		state.observer.disconnect();
		state.sheet.remove();
		doc.querySelectorAll(DECORATED_SELECTOR).forEach(el => el.removeAttribute(ATTRS.notionColor));
		this.windows.delete(doc);
	}

	/** Re-applies the colors in every window (after a color change). */
	private refresh(): void {
		this.updateStylesheets();
		for (const [doc] of this.windows) decorateTags(doc.body, this.colors);
	}

	// Editor hashtag rules: one per colored tag, from the picked colors and,
	// while auto is on, the generated color of every vault tag
	private tagStylesheet(): string {
		const colorMap: Record<string, string> = {};
		for (const [tag, color] of Object.entries(this.colors.map)) colorMap[tag] = color;
		if (this.auto()) {
			for (const tag of readVaultTagNames(this.app)) {
				const color = this.colors.tagColor(tag);
				if (color) colorMap[tag.toLowerCase()] = color;
			}
		}
		return buildTagStylesheet(colorMap);
	}

	// Replaces the editor hashtag rules of every window
	private updateStylesheets(): void {
		const css = this.tagStylesheet();
		for (const [, { sheet }] of this.windows) sheet.update(css);
	}

	// Mutations come batched (one callback per task): decorate what was added.
	// instanceOf, not instanceof: popout nodes come from another window's classes
	private onMutations(mutations: MutationRecord[]): void {
		const roots = new Set<Element>();
		for (const mutation of mutations) {
			// Pill content is filled after the pill is attached
			const pill = mutation.target.instanceOf(Element) ? mutation.target.closest(`.${CLASSES.pill}`) : null;
			if (pill) roots.add(pill);
			mutation.addedNodes.forEach(node => {
				if (node.instanceOf(Element)) roots.add(node);
			});
		}
		roots.forEach(root => {
			if (root.isConnected) decorateTags(root, this.colors);
		});
	}

	/** Right-click (long press on a touch screen) on a tag: "Change color" opens the palette on it. */
	private onContextMenu(evt: MouseEvent): void {
		// A long press already opened the menu on this press: skip the contextmenu
		// some devices still send, so the menu does not open twice
		if (Date.now() - this.suppressContextMenuAt < 1000) {
			this.suppressContextMenuAt = 0;
			evt.preventDefault();
			evt.stopPropagation();
			return;
		}
		const tagEl = findTagElement(evt.target);
		const tag = tagEl ? readTagName(tagEl) : null;
		if (!tagEl || !tag) return;
		// A touch contextmenu that arrives before the delay is this press: no second menu later
		const fromTouch = this.longPressTimer !== null;
		this.cancelLongPress();
		evt.preventDefault();
		evt.stopPropagation();
		if (fromTouch) this.tailPending = true;
		this.buildTagMenu(tagEl, tag).showAtMouseEvent(evt);
	}

	// A finger held on a tag arms the long press; a tap or a scroll leaves it alone
	private onPointerDown(evt: PointerEvent): void {
		// A new press is a deliberate interaction: no guard survives it
		this.tailPending = false;
		this.suppressContextMenuAt = 0;
		if (evt.pointerType !== 'touch') return;
		this.cancelLongPress();
		const tagEl = findTagElement(evt.target);
		const tag = tagEl ? readTagName(tagEl) : null;
		if (!tagEl || !tag) return;
		const x = evt.clientX;
		const y = evt.clientY;
		this.longPressStart = { x, y };
		this.longPressTimer = window.setTimeout(() => {
			this.longPressTimer = null;
			this.longPressStart = null;
			this.suppressContextMenuAt = Date.now();
			this.tailPending = true;
			this.showTagMenu(tagEl, tag, x, y);
		}, LONG_PRESS_MS);
	}

	// A finger that moves over the threshold before the delay is scrolling
	private onPointerMove(evt: PointerEvent): void {
		if (evt.pointerType !== 'touch' || this.longPressTimer === null || !this.longPressStart) return;
		const moved = Math.hypot(evt.clientX - this.longPressStart.x, evt.clientY - this.longPressStart.y);
		if (moved > DRAG_THRESHOLD) this.cancelLongPress();
	}

	// The compatibility mouse events of a touch that opened a menu, from its release on:
	// they must not reach the menu and close it on the spot
	private onPointerEnd(evt: PointerEvent, doc: Document): void {
		if (evt.pointerType !== 'touch') return;
		this.cancelLongPress();
		if (!this.tailPending) return;
		this.tailPending = false;
		this.disarmTail?.();
		this.disarmTail = swallowTouchTail(doc.defaultView ?? window);
	}

	private cancelLongPress(): void {
		if (this.longPressTimer !== null) window.clearTimeout(this.longPressTimer);
		this.longPressTimer = null;
		this.longPressStart = null;
	}

	// The menu of a tag, anchored at a point of the window (a long press)
	private showTagMenu(tagEl: HTMLElement, tag: string, x: number, y: number): void {
		this.buildTagMenu(tagEl, tag).showAtPosition({ x, y });
	}

	private buildTagMenu(tagEl: HTMLElement, tag: string): Menu {
		const menu = new Menu();
		menu.addItem(item => item
			.setTitle('Change color')
			.setIcon('palette')
			.onClick(() => this.pick(tagEl, tag)));
		return menu;
	}

	private pick(anchor: HTMLElement, tag: string, onClose?: () => void): void {
		openColorPalette(anchor, this.colors.get(tag), color => void this.colors.set(tag, color), onClose);
	}

	// From the command there is no tag on screen: anchor the palette where the modal was
	private pickFromCenter(tag: string): void {
		const anchor = activeDocument.body.createDiv({ cls: CLASSES.paletteAnchor });
		this.pick(anchor, tag, () => anchor.remove());
	}
}
