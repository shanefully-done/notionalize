import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RUN_DIR } from '../harness/constants';
import {
	LANDSCAPE_PHONE_VIEWPORT, PHONE_VIEWPORT,
	emulateDesktop, emulateMobile, setMobileViewport,
} from '../harness/mobile';
import { useObsidian } from '../harness/useObsidian';
import { activePath, createFile, exists, frontmatter, openBase } from '../harness/workspace';

const OUT_DIR = path.join(RUN_DIR, 'mobile');
const BASE = 'Tasks/Tasks.base';
// Timeline hour zoom: one day is 24 hours wide (src/features/timeline/constants.ts)
const HOUR = 56;
const TIMEOUT = 120_000;

const sleep = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

function today(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const WIDTH_BASE = 'Mobile/Width/Width.base';
const WIDTH_BASE_CONTENT = `filters:
  and:
    - file.inFolder("Mobile/Width")
    - file.ext == "md"
views:
  - type: notional-board
    name: Board
    notionalColumnProperty: note.status
    columnWidth: 480
`;

const REORDER_BASE = 'MobileReorder/Reorder.base';
const REORDER_BASE_CONTENT = `filters:
  and:
    - file.inFolder("MobileReorder")
    - file.ext == "md"
views:
  - type: notional-timeline
    name: Timeline
    startProperty: note.start
    endProperty: note.end
    sort:
      - property: note.start
        direction: ASC
`;

const HOUR_BASE = 'MobileHour/Hour.base';
const HOUR_BASE_CONTENT = `filters:
  and:
    - file.inFolder("MobileHour")
    - file.ext == "md"
views:
  - type: notional-timeline
    name: Timeline
    startProperty: note.when
    endProperty: note.until
    zoom: hour
`;

const CREATE_BASE = 'MobileCreate/Create.base';
const CREATE_BASE_CONTENT = `filters:
  and:
    - file.inFolder("MobileCreate")
    - file.ext == "md"
views:
  - type: notional-timeline
    name: Timeline
    startProperty: note.start
    endProperty: note.end
    zoom: hour
`;

describe('mobile emulation: board and timeline', () => {
	const { page } = useObsidian();

	beforeAll(async () => {
		fs.mkdirSync(OUT_DIR, { recursive: true });
		await emulateMobile(page(), { phone: true });
		// The reload rebuilds the app: wait until every feature is running and the vault is indexed
		await page().waitFor(() => {
			const { features } = app.plugins.plugins.notionalize;
			const enabled = features.definitions.filter((d: { id: string; desktopOnly: boolean }) => !d.desktopOnly && features.isEnabled(d.id));
			return enabled.every((d: { id: string }) => features.isAvailable(d.id) && features.isRunning(d.id))
				&& !!app.metadataCache.getCache('Tasks/Task A.md')?.frontmatter
				&& app.vault.getMarkdownFiles().length >= 8;
		});
		// side-peek is desktopOnly, so the emulation still runs it: the board and timeline
		// open in place instead of in the side panel
		await setSidePeek(false);
	}, TIMEOUT);

	afterAll(async () => {
		await setSidePeek(true).catch(() => undefined);
		await emulateDesktop(page()).catch(() => undefined);
	});

	// One test that changes the viewport must not leave the next one in landscape
	afterEach(async () => {
		await setMobileViewport(page(), PHONE_VIEWPORT).catch(() => undefined);
	});

	// A long press can make the emulation synthesize a contextmenu, so Obsidian opens
	// its menu; its dismiss animation freezes in the hidden window and leaves the
	// backdrop over the next test. Finish the paint, then dismiss what is left.
	beforeEach(async () => {
		await page().send('Page.captureScreenshot', { format: 'png' }).catch(() => undefined);
		await page().evaluate(() => {
			document.querySelectorAll<HTMLElement>('.suggestion-bg').forEach(el => el.click());
		}).catch(() => undefined);
		await page().send('Page.captureScreenshot', { format: 'png' }).catch(() => undefined);
		await page().waitFor(() => !document.querySelector('.menu') && !document.querySelector('.suggestion-bg')).catch(() => undefined);
	});

	/** The side-peek feature is `desktopOnly`, so it still runs in the emulation (unlike a real phone). */
	async function setSidePeek(on: boolean): Promise<void> {
		await page().evaluate(async (enabled: boolean) => {
			const { features } = app.plugins.plugins.notionalize;
			await (enabled ? features.enable('side-peek') : features.disable('side-peek'));
		}, on);
	}

	async function screenshot(name: string): Promise<void> {
		fs.mkdirSync(OUT_DIR, { recursive: true });
		await page().screenshot(path.join(OUT_DIR, name));
	}

	async function closeMenu(): Promise<void> {
		await page().press('Escape');
		await dismissMenu();
	}

	/** Lets a closing menu (and its backdrop) finish, which needs a paint in a hidden window. */
	async function dismissMenu(): Promise<void> {
		await page().send('Page.captureScreenshot', { format: 'png' }).catch(() => undefined);
		await page().waitFor(() => !document.querySelector('.menu') && !document.querySelector('.suggestion-bg')).catch(() => undefined);
	}

	/** Lets an opening modal reach its place before its buttons are measured. */
	async function settleModal(): Promise<void> {
		await page().send('Page.captureScreenshot', { format: 'png' }).catch(() => undefined);
		await page().waitFor(() => {
			const modal = document.querySelector<HTMLElement>('.modal-container .modal');
			return !modal || getComputedStyle(modal).transform === 'none';
		}).catch(() => undefined);
	}

	/**
	 * Obsidian's phone menus slide up, but their motion starts after the next paint
	 * and the emulated window is invisible: without a forced frame the menu stays
	 * translated below the viewport.
	 */
	async function settleMenu(): Promise<void> {
		// The slide-in waits for a paint before it starts; a hidden window only paints
		// when asked, so force one, then wait for the sheet to reach its place.
		await page().send('Page.captureScreenshot', { format: 'png' }).catch(() => undefined);
		await page().waitFor(() => {
			const menu = document.querySelector<HTMLElement>('.menu');
			return !menu || getComputedStyle(menu).transform === 'none';
		}).catch(() => undefined);
	}

	/** Activates a menu item, then lets the menu's dismiss animation run to completion. */
	async function chooseMenuItem(label: string): Promise<void> {
		await page().tap(await menuItemPoint(label));
		await dismissMenu();
	}

	/** Opens a board on its columns and cards. */
	async function openBoard(path = BASE, view = 'Board'): Promise<void> {
		await openBase(page(), path, view);
		await page().waitFor((scope: string) => {
			const columns = document.querySelectorAll(`${scope} .notional-board-column`).length;
			const cards = document.querySelectorAll(`${scope} .notional-board-card`).length;
			return columns > 0 && cards > 0;
		}, '.workspace-leaf.mod-active');
	}

	/** Opens a timeline on at least one bar. */
	async function openTimeline(path = BASE, view = 'Timeline'): Promise<void> {
		await openBase(page(), path, view);
		await page().waitFor((scope: string) => document.querySelectorAll(`${scope} .notional-timeline-bar`).length > 0, '.workspace-leaf.mod-active');
	}

	/** Expands the list, whether the saved layout starts collapsed or already shows it. */
	async function openTimelineList(): Promise<void> {
		const show = await page().evaluate(() => !!document.querySelector<HTMLElement>('.workspace-leaf.mod-active button[aria-label="Show list"]'));
		if (show) await page().tap(`.workspace-leaf.mod-active button[aria-label="Show list"]`);
		await page().waitFor(() => document.querySelector(`.workspace-leaf.mod-active .notional-timeline-canvas`)?.classList.contains('has-sidebar'));
	}

	/** Center of a card of the board, scrolled into view. */
	function cardPoint(title: string) {
		return page().waitFor((t: string, scope: string) => {
			const el = Array.from(document.querySelectorAll(`${scope} .notional-board-card`))
				.find(c => c.querySelector('.notional-board-card-title')?.textContent?.includes(t));
			if (!el) return null;
			el.scrollIntoView({ block: 'center', inline: 'center' });
			const rect = el.getBoundingClientRect();
			if (!rect.width) return null;
			const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
			const hit = document.elementFromPoint(point.x, point.y);
			return hit && el.contains(hit) ? point : null;
		}, title, '.workspace-leaf.mod-active');
	}

	/** Center of a visible menu item by its exact text. */
	function menuItemPoint(label: string) {
		return page().waitFor((l: string) => {
			const item = Array.from(document.querySelectorAll('.menu .menu-item'))
				.find(el => el.textContent?.trim() === l);
			const rect = item?.getBoundingClientRect();
			return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
		}, label);
	}

	/**
	 * A point on a timeline bar that hits the bar itself (not a link, a property
	 * chip, the note icon or a resize handle), scrolled into view.
	 */
	function barPoint(title: string) {
		return page().waitFor((t: string, scope: string) => {
			const bar = Array.from(document.querySelectorAll(`${scope} .notional-timeline-bar`))
				.find(b => b.textContent?.includes(t));
			if (!bar) return null;
			bar.scrollIntoView({ block: 'center', inline: 'center' });
			const rect = bar.getBoundingClientRect();
			if (!rect.width) return null;
			for (let fx = 0.9; fx >= 0.15; fx -= 0.1) {
				const point = { x: Math.min(rect.x + rect.width * fx, innerWidth - 4), y: rect.y + rect.height / 2 };
				const hit = document.elementFromPoint(point.x, point.y) as HTMLElement | null;
				if (!hit || !bar.contains(hit)) continue;
				if (hit.closest('a, .notional-timeline-prop-editable, .notional-icon')) continue;
				return point;
			}
			return null;
		}, title, '.workspace-leaf.mod-active');
	}

	interface Point { x: number; y: number }

	/**
	 * Center of a list title once no render replaces it between polls. Expanding the
	 * list ends with a ResizeObserver render that rebuilds every row; pressing before
	 * it would press an element that is about to be detached.
	 */
	async function stableTitlePoint(title: string): Promise<Point> {
		// The observer runs on a rendering step: force one in the hidden window
		await page().send('Page.captureScreenshot', { format: 'png' }).catch(() => undefined);
		return page().waitFor((t: string, scope: string) => {
			const el = Array.from(document.querySelectorAll<HTMLElement>(`${scope} .notional-timeline-sidebar-title`))
				.find(e => e.textContent?.includes(t));
			if (!el) return null;
			const w = window as unknown as { __stableTitle?: HTMLElement };
			if (w.__stableTitle !== el) {
				w.__stableTitle = el;
				return null;
			}
			const rect = el.getBoundingClientRect();
			return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
		}, title, '.workspace-leaf.mod-active');
	}

	/** One touch event through CDP, so a press can be inspected while it is still held. */
	async function touch(type: 'touchStart' | 'touchMove' | 'touchEnd', point: Point = { x: 0, y: 0 }): Promise<void> {
		await page().send('Input.dispatchTouchEvent', {
			type,
			touchPoints: type === 'touchEnd' ? [] : [{ x: point.x, y: point.y, id: 0, radiusX: 1, radiusY: 1, force: 1 }],
		});
	}

	/** Runs a raw touch gesture, releasing the finger even when an assertion throws. */
	async function withTouch(run: () => Promise<void>): Promise<void> {
		try {
			await run();
		} finally {
			await touch('touchEnd').catch(() => undefined);
		}
	}

	/**
	 * Long press of a card/bar whose menu must not open before the release: checks at
	 * 450 ms (still under the 500 ms threshold), then keeps the finger down past it.
	 */
	async function holdWithoutGhost(point: Point, holdMs = 450): Promise<void> {
		await touch('touchStart', point);
		await sleep(holdMs);
		expect(await page().evaluate(() => ({
			boardGhost: document.querySelectorAll('.notional-board-ghost').length,
			boardDragging: document.body.classList.contains('notional-board-dragging'),
			timelineGhost: document.querySelectorAll('.notional-timeline-ghost.is-visible').length,
			timelineTooltip: document.querySelectorAll('.notional-timeline-tooltip').length,
		}))).toEqual({ boardGhost: 0, boardDragging: false, timelineGhost: 0, timelineTooltip: 0 });
		await sleep(200);
	}

	// ─── Board ────────────────────────────────────────────────────────────────

	it('board: long press shows no ghost and opens the card menu, which stays open', async () => {
		await openBoard();
		const boards = await page().evaluate(() => ({
			columns: Array.from(document.querySelectorAll('.workspace-leaf.mod-active .notional-board-column-header'))
				.map(h => h.querySelector('.notional-board-column-chip')?.textContent?.trim() ?? null),
			cards: document.querySelectorAll('.workspace-leaf.mod-active .notional-board-card').length,
		}));
		expect(boards.columns).toEqual(expect.arrayContaining(['Not started', 'In progress', 'Done']));
		expect(boards.cards).toBeGreaterThan(0);

		const taskB = await cardPoint('Task B');
		// Press past the 500 ms long-press threshold, release without moving
		await withTouch(async () => {
			await holdWithoutGhost(taskB);
			await sleep(250);
		});
		const menu = await page().waitFor(() => {
			const items = Array.from(document.querySelectorAll('.menu .menu-item')).map(i => i.textContent?.trim());
			return items.length ? {
				menus: document.querySelectorAll('.menu').length,
				items,
				ghost: document.querySelectorAll('.notional-board-ghost').length,
				active: app.workspace.getActiveFile()?.path ?? null,
			} : null;
		});
		await settleMenu();
		expect(menu.menus).toBe(1);
		expect(menu.items).toContain('Select');
		expect(menu.ghost).toBe(0);
		// The synthesized click of the touch must not open the note
		expect(menu.active).toBe('Tasks/Tasks.base');
		await sleep(500);
		expect(await page().evaluate(() => document.querySelectorAll('.menu').length)).toBe(1);
		await screenshot('20-board-card-menu.png');
		await closeMenu();
	}, TIMEOUT);

	it('board: Select and Deselect in the card menu drive the selection and the touch delete bar', async () => {
		await openBoard();
		const taskB = await cardPoint('Task B');
		await page().longPress(taskB, 700);
		await page().waitFor(() => !!document.querySelector('.menu'));
		await settleMenu();
		await chooseMenuItem('Select');
		await page().waitFor(() => !!document.querySelector(`.workspace-leaf.mod-active .notional-board-card[data-path="Tasks/Task B.md"].is-selected`));
		const selection = await page().evaluate(() => {
			const bar = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board-selection-bar');
			const del = bar?.querySelector<HTMLElement>('[aria-label="Delete selected notes"]');
			return {
				hasSelection: bar?.classList.contains('has-selection') ?? false,
				display: bar ? getComputedStyle(bar).display : null,
				deleteVisible: !!del && del.offsetParent !== null,
			};
		});
		expect(selection).toEqual({ hasSelection: true, display: 'flex', deleteVisible: true });

		// The menu now offers Deselect, and it clears the card and the bar
		await page().longPress(await cardPoint('Task B'), 700);
		await page().waitFor(() => !!document.querySelector('.menu'));
		await settleMenu();
		const item = await page().waitFor(() => Array.from(document.querySelectorAll('.menu .menu-item'))
			.map(el => el.textContent?.trim()).find(text => text === 'Deselect') ?? null);
		expect(item).toBe('Deselect');
		await chooseMenuItem('Deselect');
		await page().waitFor(() => !document.querySelector(`.workspace-leaf.mod-active .notional-board-card[data-path="Tasks/Task B.md"].is-selected`));
		expect(await page().evaluate(() => {
			const bar = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board-selection-bar');
			return { hasSelection: bar?.classList.contains('has-selection') ?? false, display: bar ? getComputedStyle(bar).display : null };
		})).toEqual({ hasSelection: false, display: 'none' });
	}, TIMEOUT);

	it('board: the touch delete bar removes the selected note', async () => {
		await createFile(page(), 'Tasks/Delete card.md', '---\nstatus: Not started\n---\n');
		await openBoard();
		await page().longPress(await cardPoint('Delete card'), 700);
		await page().waitFor(() => !!document.querySelector('.menu'));
		await settleMenu();
		await chooseMenuItem('Select');
		await page().waitFor(() => !!document.querySelector(`.workspace-leaf.mod-active .notional-board-card[data-path="Tasks/Delete card.md"].is-selected`));
		await page().tap('.workspace-leaf.mod-active [aria-label="Delete selected notes"]');
		await page().waitFor(() => !!document.querySelector('.modal-container'));
		await settleModal();
		await page().tap('.modal-button-container button.mod-warning');
		await page().waitFor(() => !app.vault.getAbstractFileByPath('Tasks/Delete card.md'));
		expect(await exists(page(), 'Tasks/Delete card.md')).toBe(false);
		await page().waitFor(() => {
			const bar = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board-selection-bar');
			return !bar || !bar.classList.contains('has-selection');
		});
	}, TIMEOUT);

	it('board: a touch drag shows its ghost only after the first move and writes the new column', async () => {
		await createFile(page(), 'Tasks/Drag card.md', '---\nstatus: Not started\n---\n');
		await openBoard();
		const start = await cardPoint('Drag card');
		const target = await page().waitFor((w: number) => {
			const column = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .notional-board-column'))
				.find(c => c.querySelector('.notional-board-column-chip')?.textContent?.trim() === 'In progress');
			const rect = column?.getBoundingClientRect();
			if (!rect) return null;
			// The next column can start off the phone viewport: drop inside its visible part
			return { x: Math.min(rect.x + 20, w - 20), y: rect.y + rect.height / 2 };
		}, PHONE_VIEWPORT.width);
		await withTouch(async () => {
			await holdWithoutGhost(start);
			await touch('touchMove', { x: start.x + 12, y: start.y });
			await page().waitFor(() => document.querySelectorAll('.notional-board-ghost').length > 0);
			for (let i = 2; i <= 8; i++) {
				await touch('touchMove', { x: start.x + ((target.x - start.x) * i) / 8, y: start.y + ((target.y - start.y) * i) / 8 });
				await sleep(60);
			}
		});
		await page().waitFor(() => app.metadataCache.getCache('Tasks/Drag card.md')?.frontmatter?.status === 'In progress');
		expect((await frontmatter(page(), 'Tasks/Drag card.md')).status).toBe('In progress');
		// The release must not also open the card
		await sleep(500);
		expect(await activePath(page())).toBe('Tasks/Tasks.base');
		await screenshot('20-board-drag.png');
	}, TIMEOUT);

	it('board: a saved 480 px column is capped to the phone viewport and kept in landscape', async () => {
		await createFile(page(), WIDTH_BASE, WIDTH_BASE_CONTENT);
		await createFile(page(), 'Mobile/Width/Card.md', '---\nstatus: Done\n---\n');
		await openBoard(WIDTH_BASE);
		const box = () => page().waitFor(() => {
			const root = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board');
			const column = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board-column');
			if (!root || !column) return null;
			const value = getComputedStyle(root).getPropertyValue('--notional-board-column-width').trim();
			return value ? { value, width: Math.round(column.getBoundingClientRect().width), viewport: innerWidth } : null;
		});
		// Platform.isPhone is true at 390×844 under the emulation: 390 − 40 margin
		expect(await box()).toEqual({ value: '350px', width: 350, viewport: 390 });
		await screenshot('20-board-width.png');

		// Landscape 844×390: the cap is above the saved width, so the saved one comes back
		await setMobileViewport(page(), LANDSCAPE_PHONE_VIEWPORT);
		await page().waitFor((w: number) => innerWidth === w, LANDSCAPE_PHONE_VIEWPORT.width);
		const landscape = await page().waitFor(() => {
			const root = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board');
			const value = root ? getComputedStyle(root).getPropertyValue('--notional-board-column-width').trim() : '';
			return value === '480px' ? { value, width: Math.round(root!.getBoundingClientRect().width) } : null;
		});
		expect(landscape.value).toBe('480px');
		await screenshot('20-board-landscape.png');
		await setMobileViewport(page(), PHONE_VIEWPORT);
		await page().waitFor((w: number) => innerWidth === w, PHONE_VIEWPORT.width);
	}, TIMEOUT);

	it('board: an edge swipe opens the drawer exactly when the native table does', async () => {
		// The drawer gesture is Obsidian's own, at the window edge: judge the board
		// against the native table rather than against a count of our choosing.
		const drawers = () => page().evaluate(() => Array.from(document.querySelectorAll('.workspace-drawer'))
			.filter(el => (el as HTMLElement).offsetParent !== null).length);
		// Inside the content, 60 px from its left edge
		const edgeSwipe = await page().waitFor(() => {
			const leaf = document.querySelector('.workspace-leaf.mod-active')?.getBoundingClientRect();
			return leaf?.width ? { x: leaf.x + 60, y: leaf.y + 200, end: leaf.x + 60 + 280 } : null;
		});

		await openBase(page(), BASE, 'Table');
		await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .bases-table-container'));
		await page().swipe({ x: edgeSwipe.x, y: edgeSwipe.y }, { x: edgeSwipe.end, y: edgeSwipe.y });
		await sleep(300);
		const native = await drawers();

		await closeOpenDrawers();
		await openBoard();
		// The board scrolls horizontally: an edge swipe must not also scroll it into the drawer
		await page().evaluate(() => {
			const root = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board');
			if (root) root.scrollLeft = 0;
		});
		await page().swipe({ x: edgeSwipe.x, y: edgeSwipe.y }, { x: edgeSwipe.end, y: edgeSwipe.y });
		await sleep(300);
		const board = await drawers();
		await screenshot('20-board-edge.png');
		expect({ native, board }).toEqual({ native, board: native });
	}, TIMEOUT);

	/** The left drawer is a modal in the phone UI: close it so the next view is usable. */
	async function closeOpenDrawers(): Promise<void> {
		await page().evaluate(() => {
			document.querySelectorAll<HTMLElement>('.workspace-drawer.mod-left.is-active .workspace-drawer-header-icon')
				.forEach(el => el.click());
		});
		await sleep(200);
	}

	// ─── Timeline ─────────────────────────────────────────────────────────────

	it('timeline: the phone layout starts collapsed and Show list / the header toggle it', async () => {
		await openTimeline();
		await sleep(300);
		expect(await page().evaluate(() => ({
			sidebar: document.querySelector('.workspace-leaf.mod-active .notional-timeline-canvas')?.classList.contains('has-sidebar') ?? true,
			cells: document.querySelectorAll('.workspace-leaf.mod-active .notional-timeline-sidebar-cell').length,
			showList: !!document.querySelector('.workspace-leaf.mod-active button[aria-label="Show list"]'),
		}))).toEqual({ sidebar: false, cells: 0, showList: true });
		await screenshot('21-timeline-collapsed.png');

		await page().tap(`.workspace-leaf.mod-active button[aria-label="Show list"]`);
		await page().waitFor(() => document.querySelector(`.workspace-leaf.mod-active .notional-timeline-canvas`)?.classList.contains('has-sidebar'));
		expect(await page().evaluate(() => document.querySelectorAll(`.workspace-leaf.mod-active .notional-timeline-sidebar-cell`).length)).toBeGreaterThan(0);

		// The locate button only shows on hover with a mouse: visible on touch without it
		const locate = await page().waitFor(() => {
			const el = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-timeline-locate`);
			return el ? getComputedStyle(el).opacity : null;
		});
		expect(locate).toBe('1');

		await page().tap(`.workspace-leaf.mod-active .notional-timeline-collapse-btn`);
		await page().waitFor(() => !document.querySelector(`.workspace-leaf.mod-active .notional-timeline-canvas`)?.classList.contains('has-sidebar'));
		expect(await page().evaluate(() => document.querySelectorAll(`.workspace-leaf.mod-active .notional-timeline-sidebar-cell`).length)).toBe(0);
	}, TIMEOUT);

	it('timeline: a long press on a bar opens its menu without opening the note', async () => {
		await createFile(page(), 'Tasks/Timeline menu.md', `---\nstatus: Done\nstart: ${today()}\nend: ${today()}\n---\n`);
		await openTimeline();
		const bar = await barPoint('Timeline menu');
		await page().longPress(bar, 700);
		const menu = await page().waitFor(() => {
			const items = Array.from(document.querySelectorAll('.menu .menu-item')).map(i => i.textContent?.trim());
			return items.length ? { menus: document.querySelectorAll('.menu').length, items } : null;
		});
		await settleMenu();
		expect(menu.menus).toBe(1);
		expect(menu.items).toContain('Select');
		expect(await activePath(page())).toBe('Tasks/Tasks.base');
		await screenshot('21-timeline-bar-menu.png');
		await closeMenu();
	}, TIMEOUT);

	it('timeline: a long press on a list title opens its menu, not the note', async () => {
		await openTimeline();
		await openTimelineList();
		const before = await activePath(page());
		const titlePoint = await stableTitlePoint('Task A');
		await page().longPress(titlePoint, 700);
		await page().waitFor(() => !!document.querySelector('.menu'));
		await settleMenu();
		const menu = await page().waitFor(() => {
			const items = Array.from(document.querySelectorAll('.menu .menu-item')).map(i => i.textContent?.trim());
			return items.length ? items : null;
		});
		expect(menu).toEqual(expect.arrayContaining(['Rename']));
		await screenshot('21-timeline-title-menu.png');
		// The long press must not also open the note (the synthesized click is swallowed)
		expect(await activePath(page())).toBe(before);
		await closeMenu();
	}, TIMEOUT);

	it('timeline: a re-render during a long press on a list title does not open the note', async () => {
		await openTimeline();
		await openTimelineList();
		const titlePoint = await stableTitlePoint('Task A');
		const before = await activePath(page());
		expect(await page().evaluate((pt: { x: number; y: number }) => {
			const title = document.elementFromPoint(pt.x, pt.y)?.closest<HTMLElement>('.notional-timeline-sidebar-title');
			title?.setAttribute('data-pressed-title', '1');
			return !!title;
		}, titlePoint)).toBe(true);
		await withTouch(async () => {
			await touch('touchStart', titlePoint);
			await sleep(100);
			// A color update re-renders every row while the finger is still down. The press
			// timer then finds its title detached: the release's click lands on the new one.
			await page().evaluate(async () => {
				const colors = (app.plugins.plugins.notionalize.features as unknown as { context: { services: { colors: { set(v: string, c: string | null): Promise<void> } } } })
					.context.services.colors;
				await colors.set('notional-e2e-race', 'red');
			});
			await page().waitFor(() => !document.querySelector('[data-pressed-title="1"]'));
			await sleep(500);
		});
		await sleep(300);
		await page().evaluate(async () => {
			const colors = (app.plugins.plugins.notionalize.features as unknown as { context: { services: { colors: { set(v: string, c: string | null): Promise<void> } } } })
				.context.services.colors;
			await colors.set('notional-e2e-race', null);
		});
		expect(await activePath(page())).toBe(before);
		expect(await page().evaluate(() => !!document.querySelector('.workspace-leaf.mod-active .notional-timeline-canvas'))).toBe(true);
		await dismissMenu();
	}, TIMEOUT);
	it('timeline: Select in the bar menu shows the touch delete button, which removes the note', async () => {
		await createFile(page(), 'Tasks/Timeline delete.md', `---\nstatus: Done\nstart: ${today()}\nend: ${today()}\n---\n`);
		await openTimeline();
		await page().longPress(await barPoint('Timeline delete'), 700);
		await page().waitFor(() => !!document.querySelector('.menu'));
		await settleMenu();
		await chooseMenuItem('Select');
		await page().waitFor(() => !!document.querySelector(`.workspace-leaf.mod-active .notional-timeline-bar[data-path="Tasks/Timeline delete.md"].is-selected`));
		const selection = await page().evaluate(() => {
			const del = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-timeline-toolbar-delete`);
			const shortcut = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-timeline-selection-hint-shortcut`);
			const hint = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-timeline-selection-hint`);
			return {
				deleteVisible: !!del && getComputedStyle(del).display !== 'none',
				shortcutDisplay: shortcut ? getComputedStyle(shortcut).display : null,
				hint: hint?.textContent?.trim() ?? '',
			};
		});
		expect(selection).toMatchObject({ deleteVisible: true, shortcutDisplay: 'none' });
		expect(selection.hint.startsWith('1 selected')).toBe(true);
		await screenshot('21-timeline-selection.png');

		await page().tap(`.workspace-leaf.mod-active .notional-timeline-toolbar-delete`);
		await page().waitFor(() => !!document.querySelector('.modal-container'));
		await settleModal();
		await page().tap('.modal-button-container button.mod-warning');
		await page().waitFor(() => !app.vault.getAbstractFileByPath('Tasks/Timeline delete.md'));
		expect(await exists(page(), 'Tasks/Timeline delete.md')).toBe(false);
	}, TIMEOUT);

	it('timeline: a touch drag on a row reorders the bars and shows no preview while held', async () => {
		await createFile(page(), REORDER_BASE, REORDER_BASE_CONTENT);
		// One-day bars: narrower than both touch resize hit areas, so the press moves them
		await createFile(page(), 'MobileReorder/Order A.md', '---\nstart: 2026-12-01\nend: 2026-12-01\n---\n');
		await createFile(page(), 'MobileReorder/Order B.md', '---\nstart: 2026-12-01\nend: 2026-12-01\n---\n');
		await openTimeline(REORDER_BASE);
		const bar = await barPoint('Order A');
		await withTouch(async () => {
			await holdWithoutGhost(bar, 600);
			for (const dy of [6, 14, 26, 44, 70, 100]) {
				await touch('touchMove', { x: bar.x, y: bar.y + dy });
				await sleep(40);
			}
		});
		const order = await page().waitFor(() => {
			const a = app.metadataCache.getCache('MobileReorder/Order A.md')?.frontmatter?.['timeline-order'];
			const b = app.metadataCache.getCache('MobileReorder/Order B.md')?.frontmatter?.['timeline-order'];
			return typeof a === 'number' && typeof b === 'number' ? { a, b } : null;
		});
		expect(order.a).not.toBe(order.b);
		// The release must not also open the note
		await sleep(500);
		expect(await activePath(page())).toBe(REORDER_BASE);
	}, TIMEOUT);

	it('timeline: resize grips are visible on touch and dragging the end grip writes times', async () => {
		await createFile(page(), HOUR_BASE, HOUR_BASE_CONTENT);
		await createFile(page(), 'MobileHour/Event.md', `---\nwhen: ${today()}T10:00\nuntil: ${today()}T11:00\n---\n`);
		await openTimeline(HOUR_BASE);
		const grip = await page().waitFor(() => {
			const bar = Array.from(document.querySelectorAll(`.workspace-leaf.mod-active .notional-timeline-bar`))
				.find(b => b.textContent?.includes('Event'));
			const handle = bar?.querySelector<HTMLElement>('.notional-timeline-handle--end');
			if (!handle) return null;
			handle.scrollIntoView({ block: 'center', inline: 'center' });
			const rect = handle.getBoundingClientRect();
			return {
				point: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
				opacity: getComputedStyle(handle, '::after').opacity,
				hitWidth: parseFloat(getComputedStyle(handle, '::before').width) || 0,
			};
		});
		// Always-visible grip and its 24 px touch hit area (CSS under `hover: none`)
		expect(grip.opacity).toBe('1');
		expect(grip.hitWidth).toBeGreaterThanOrEqual(24);
		await screenshot('21-timeline-resize.png');

		await withTouch(async () => {
			await touch('touchStart', grip.point);
			await sleep(600);
			for (const dx of [10, 28]) {
				await touch('touchMove', { x: grip.point.x + dx, y: grip.point.y });
				await sleep(50);
			}
		});
		const resized = await page().waitFor(() => {
			const until = String(app.metadataCache.getCache('MobileHour/Event.md')?.frontmatter?.until ?? '');
			return until.includes('T') && !until.endsWith('T11:00') ? until : null;
		});
		// 28 px in the hour zoom is 30 minutes
		expect(resized).toBe(`${today()}T11:30`);
	}, TIMEOUT);

	it('timeline: two-step create shows a ghost first, then creates at the ghost\'s left edge', async () => {
		await createFile(page(), CREATE_BASE, CREATE_BASE_CONTENT);
		// A timed bar gives the hour scale a known position: its left edge is 10:00
		await createFile(page(), 'MobileCreate/Ref.md', `---\nstart: ${today()}T10:00\nend: ${today()}T12:00\n---\n`);
		await openBase(page(), CREATE_BASE, 'Timeline');
		const geom = await page().waitFor(() => {
			const track = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-row-new .notional-timeline-track');
			const ref = Array.from(document.querySelectorAll<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-bar'))
				.find(b => b.textContent?.includes('Ref'));
			if (!track || !ref) return null;
			ref.scrollIntoView({ block: 'center', inline: 'center' });
			const tr = track.getBoundingClientRect();
			const rr = ref.getBoundingClientRect();
			if (!tr.width || !rr.width) return null;
			return { left: tr.left, right: Math.min(tr.right, innerWidth), y: tr.y + tr.height / 2, refX: rr.x };
		});
		const countBefore = await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length);

		// First tap: only the ghost shows, snapped to the step that holds 10:00
		await page().tap({ x: geom.refX + 4, y: geom.y });
		const ghost = await page().waitFor(() => {
			const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible');
			return el ? { left: parseFloat(el.style.left), width: el.getBoundingClientRect().width } : null;
		});
		expect(await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length)).toBe(countBefore);
		// 15-minute snap steps in the hour zoom (a day is 24 hours wide)
		const step = (HOUR * 24) * 15 / 1440;
		expect(ghost.left % step).toBeCloseTo(0, 5);
		// The ghost's left edge, read against the 10:00 reference bar
		const placedMinutes = 600 + Math.round(((geom.left + ghost.left - geom.refX) / HOUR * 60) / 15) * 15;
		const minutes = ((placedMinutes % 1440) + 1440) % 1440;
		const expected = `${today()}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
		// The finger lands inside the ghost's right end: more than half an hour after its left edge
		const fingerMinutes = 600 + ((geom.left + ghost.left + ghost.width - 8) - geom.refX) / HOUR * 60;
		expect(fingerMinutes - placedMinutes).toBeGreaterThan(30);

		// A tap elsewhere in the track moves the ghost without creating a note
		// To the right of the shown ghost, so both taps are outside it
		const ghostRight = geom.left + ghost.left + ghost.width;
		const first = { x: Math.min(ghostRight + 40, geom.right - 20), y: geom.y };
		const second = { x: Math.min(ghostRight + 120, geom.right - 20), y: geom.y };
		await page().tap(first);
		await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible'));
		const before = await page().evaluate(() => parseFloat(document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible')!.style.left));
		await page().tap(second);
		await page().waitFor((left: number) => {
			const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible');
			return !!el && parseFloat(el.style.left) !== left;
		}, before);
		expect(await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length)).toBe(countBefore);
		await page().press('Escape');
		await page().waitFor(() => !document.querySelector('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible'));

		// Show it again, then a tap inside the ghost near its right end creates the
		// note at the ghost's left edge, not under the finger
		await page().tap({ x: geom.refX + 4, y: geom.y });
		await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible'));
		await page().tap({ x: geom.left + ghost.left + ghost.width - 8, y: geom.y });
		const created = await page().waitFor<string>(() => app.vault.getMarkdownFiles().find((f: { path: string }) => f.path.startsWith('MobileCreate/') && !f.path.endsWith('Ref.md'))?.path ?? null);
		expect((await frontmatter(page(), created)).start).toBe(expected);
		expect(await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length)).toBe(countBefore + 1);
	}, TIMEOUT);
});
