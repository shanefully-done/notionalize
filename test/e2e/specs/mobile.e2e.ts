import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RUN_DIR } from '../harness/constants';
import type { ObsidianPage } from '../harness/ObsidianPage';
import {
	LANDSCAPE_PHONE_VIEWPORT, PHONE_VIEWPORT, TABLET_VIEWPORT,
	emulateDesktop, emulateMobile, mobileState, setMobileViewport,
} from '../harness/mobile';
import { useObsidian } from '../harness/useObsidian';
import { activePath, createFile, exists, frontmatter, openBase, openFile, readFile, setColor, setFeature } from '../harness/workspace';

const OUT_DIR = path.join(RUN_DIR, 'mobile');
const REPORT = path.join(OUT_DIR, 'report.json');
const BASE = 'Tasks/Tasks.base';
const ACTIVE = '.workspace-leaf.mod-active';

const sleep = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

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

const PICKER_BASE = 'MobilePicker/Picker.base';
const PICKER_BASE_CONTENT = `filters:
  and:
    - file.inFolder("MobilePicker")
    - file.ext == "md"
views:
  - type: notional-board
    name: Board
    notionalColumnProperty: note.kind
    order:
      - file.name
      - note.status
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
`;

function today(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('mobile emulation', () => {
	const { page } = useObsidian();
	// What could not be asserted, and the facts the emulation settles: kept for the run report
	const notes: { id: string; ok: boolean; detail: unknown }[] = [];

	function writeReport(): void {
		fs.mkdirSync(OUT_DIR, { recursive: true });
		fs.writeFileSync(REPORT, JSON.stringify(notes, null, 2));
	}

	async function screenshot(name: string): Promise<void> {
		fs.mkdirSync(OUT_DIR, { recursive: true });
		await page().screenshot(path.join(OUT_DIR, name));
	}

	/** The side-peek feature is `desktopOnly`, so it still runs in the emulation (unlike a real phone). */
	async function setSidePeek(on: boolean): Promise<void> {
		await page().evaluate(async (enabled: boolean) => {
			const { features } = app.plugins.plugins.notionalize;
			await (enabled ? features.enable('side-peek') : features.disable('side-peek'));
		}, on);
	}

	/** Phone emulation around a test: the desktop is restored, and side-peek re-enabled, even on failure. */
	async function underPhone(run: () => Promise<void>): Promise<void> {
		await emulateMobile(page(), { phone: true });
		// The reload rebuilds the app: wait until every feature is running and the vault is indexed
		await page().waitFor(() => {
			const { features } = app.plugins.plugins.notionalize;
			const enabled = features.definitions.filter((d: { id: string; desktopOnly: boolean }) => !d.desktopOnly && features.isEnabled(d.id));
			return enabled.every((d: { id: string }) => features.isAvailable(d.id) && features.isRunning(d.id))
				&& !!app.metadataCache.getCache('Tasks/Task A.md')?.frontmatter
				&& app.vault.getMarkdownFiles().length >= 8;
		});
		await setSidePeek(false);
		try {
			await run();
		} finally {
			writeReport();
			await setSidePeek(true).catch(() => undefined);
			await emulateDesktop(page()).catch(() => undefined);
		}
	}

	async function closePickers(): Promise<void> {
		await page().press('Escape');
		await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet.is-visible, .notional-select-dropdown.is-visible'))
			.catch(() => undefined);
	}

	/** Center of the select cell in the table row of a note. */
	function selectCellPoint(title: string) {
		return page().waitFor((t: string, scope: string) => {
			const row = Array.from(document.querySelectorAll(`${scope} .bases-tr`))
				.find(r => r.querySelector('.internal-link')?.textContent?.trim() === t);
			const cell = row?.querySelector<HTMLElement>('.notional-select-cell');
			if (!cell || cell.offsetParent === null) return null;
			cell.scrollIntoView({ block: 'center', inline: 'center' });
			const rect = cell.getBoundingClientRect();
			if (!rect.width) return null;
			const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
			// The mobile toolbar or a drawer must not sit over the cell
			return document.elementFromPoint(point.x, point.y)?.closest('.bases-td') ? point : null;
		}, title, ACTIVE);
	}

	/** Any select cell the user could tap: visible and not under the mobile toolbar. */
	function visibleSelectCellPoint() {
		return page().waitFor((scope: string) => {
			for (const cell of Array.from(document.querySelectorAll<HTMLElement>(`${scope} .notional-select-cell`))) {
				cell.scrollIntoView({ block: 'center', inline: 'center' });
				const rect = cell.getBoundingClientRect();
				if (rect.top < 0 || rect.bottom > innerHeight) continue;
				const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
				if (document.elementFromPoint(point.x, point.y)?.closest('.bases-td')) return point;
			}
			return null;
		}, ACTIVE);
	}

	function sheetOptionPoint(label: string) {
		return page().waitFor((l: string) => {
			const option = Array.from(document.querySelectorAll('.notional-select-bottom-sheet .notional-select-option'))
				.find(o => o.textContent?.replace('✓', '').trim() === l);
			if (!option) return null;
			option.scrollIntoView({ block: 'center' });
			const rect = option.getBoundingClientRect();
			return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
		}, label);
	}

	/** Opens a table on its rows (the Bases data arrives after the view). */
	async function openTable(path = BASE, view = 'Table'): Promise<void> {
		await openBase(page(), path, view);
		// Rows render first; the select cells are marked when the feature scans the view
		await page().waitFor((scope: string) => document.querySelectorAll(`${scope} .bases-tr`).length > 0
			&& document.querySelectorAll(`${scope} .notional-select-cell`).length > 0, ACTIVE);
	}

	/** Opens a board on its columns and cards. */
	async function openBoard(path = BASE, view = 'Board'): Promise<void> {
		await openBase(page(), path, view);
		await page().waitFor((scope: string) => {
			const columns = document.querySelectorAll(`${scope} .notional-board-column`).length;
			const cards = document.querySelectorAll(`${scope} .notional-board-card`).length;
			return columns > 0 && cards > 0;
		}, ACTIVE);
	}

	/** Opens a timeline on at least one bar. */
	async function openTimeline(path = BASE, view = 'Timeline'): Promise<void> {
		await openBase(page(), path, view);
		await page().waitFor((scope: string) => document.querySelectorAll(`${scope} .notional-timeline-bar`).length > 0, ACTIVE);
	}

	async function openSheetOn(title: string): Promise<void> {
		await page().waitFor(() => !document.querySelector('.notional-modal-backdrop'));
		await page().tap(await selectCellPoint(title));
		await page().waitFor(() => !!document.querySelector('.notional-select-bottom-sheet.is-visible'));
		// The sheet slides up from the bottom: tap once it has settled
		await page().waitFor(() => {
			const el = document.querySelector<HTMLElement>('.notional-select-bottom-sheet.is-visible');
			if (!el) return false;
			return Math.abs(el.getBoundingClientRect().bottom - innerHeight) < 1;
		});
	}

	async function setStatus(title: string, value: string | null): Promise<void> {
		await page().evaluate(async (t: string, v: string | null) => {
			const file = app.vault.getAbstractFileByPath(`Tasks/${t}.md`);
			await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
				if (v === null) delete fm.status;
				else fm.status = v;
			});
		}, title, value);
	}

	/** Center of a card of the board, scrolled into view. */
	function cardPoint(title: string) {
		return page().waitFor((t: string, scope: string) => {
			const el = Array.from(document.querySelectorAll(`${scope} .notional-board-card`))
				.find(c => c.querySelector('.notional-board-card-title')?.textContent?.includes(t));
			if (!el) return null;
			el.scrollIntoView({ block: 'center', inline: 'center' });
			const rect = el.getBoundingClientRect();
			return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
		}, title, ACTIVE);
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

	/** Center of a timeline bar, on its right side (away from the title and status chips). */
	function barPoint(title: string) {
		return page().waitFor((t: string, scope: string) => {
			const bar = Array.from(document.querySelectorAll(`${scope} .notional-timeline-bar`))
				.find(b => b.textContent?.includes(t));
			if (!bar) return null;
			bar.scrollIntoView({ block: 'center', inline: 'center' });
			const rect = bar.getBoundingClientRect();
			if (!rect.width) return null;
			return { x: Math.min(rect.right - 14, innerWidth - 14), y: rect.y + rect.height / 2 };
		}, title, ACTIVE);
	}

	it('emulates a phone and runs every feature a phone can load', async () => {
		await underPhone(async () => {
			const state = await mobileState(page());
			expect(state).toMatchObject({ mobile: true, phone: true, tablet: false, width: 390, height: 844 });
			expect(state.maxTouchPoints).toBeGreaterThan(0);
			const report = await page().evaluate(() => {
				const { features } = app.plugins.plugins.notionalize;
				const failures = features.definitions
					.filter((d: { id: string; desktopOnly: boolean }) => !d.desktopOnly && features.isEnabled(d.id))
					.filter((d: { id: string }) => !features.isAvailable(d.id) || !features.isRunning(d.id))
					.map((d: { id: string }) => d.id);
				return {
					failures,
					desktopOnly: features.definitions
						.filter((d: { desktopOnly: boolean }) => d.desktopOnly)
						.map((d: { id: string }) => ({ id: d.id, running: features.isRunning(d.id) })),
				};
			});
			expect(report.failures).toEqual([]);
			notes.push({ id: 'emulation', ok: true, detail: { ...state, ...report } });
		});
	}, 120_000);

	it('select picker: sheet, inline edit, dismissal, drag, heights, inputs, chips and the tablet dropdown', async () => {
		await underPhone(async () => {
			// ── Phone: a single tap opens the bottom sheet ──
			await openTable();
			await openSheetOn('Task A');
			const sheet = await page().evaluate(() => {
				const el = document.querySelector<HTMLElement>('.notional-select-bottom-sheet');
				if (!el) return null;
				const rect = el.getBoundingClientRect();
				const input = el.querySelector<HTMLInputElement>('.notional-select-input');
				const style = input ? getComputedStyle(input) : null;
				return {
					rect: { width: rect.width, height: rect.height },
					options: Array.from(el.querySelectorAll('.notional-select-option'))
						.map(o => o.textContent?.replace('✓', '').trim()),
					input: input && style && {
						autocapitalize: input.getAttribute('autocapitalize'),
						autocorrect: input.getAttribute('autocorrect'),
						spellcheck: input.getAttribute('spellcheck'),
						enterkeyhint: input.getAttribute('enterkeyhint'),
						fontSize: style.fontSize,
					},
					handle: el.querySelector('.notional-bottom-sheet-handle')?.getBoundingClientRect().height ?? 0,
				};
			});
			expect(sheet).not.toBeNull();
			expect(sheet?.options).toEqual(expect.arrayContaining(['Clear', 'Not started', 'In progress', 'Done']));
			expect(sheet?.input).toMatchObject({ autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', fontSize: '16px' });
			expect(sheet?.handle).toBeGreaterThanOrEqual(40);
			expect(Math.abs((sheet?.rect.height ?? 0) - 0.6 * 844)).toBeLessThan(6);
			await screenshot('06-select-picker.png');
			notes.push({ id: 'phone-sheet', ok: true, detail: sheet });

			// Expanded: tapping the search field raises the sheet to 90%
			await page().tap('.notional-select-bottom-sheet .notional-select-input');
			await page().waitFor(() => document.querySelector('.notional-select-bottom-sheet')?.classList.contains('is-expanded'));
			await sleep(350);
			const expanded = await page().evaluate(() => document.querySelector<HTMLElement>('.notional-select-bottom-sheet')?.getBoundingClientRect().height ?? 0);
			expect(Math.abs(expanded - 0.9 * 844)).toBeLessThan(8);
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));

			// ── Drag the handle down: the sheet closes ──
			await openSheetOn('Task A');
			const handle = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.notional-select-bottom-sheet .notional-bottom-sheet-handle');
				const rect = el?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			const sheetHeight = await page().evaluate(() => document.querySelector<HTMLElement>('.notional-select-bottom-sheet')?.getBoundingClientRect().height ?? 0);
			await page().swipe(handle, { x: handle.x, y: handle.y + sheetHeight * 0.5 }, { steps: 6 });
			await sleep(500);
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));

			// ── Dismissal belongs to the picker service: backdrop, then Escape ──
			await openSheetOn('Task A');
			await page().tap({ x: 20, y: 20 });
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));
			await openSheetOn('Task A');
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));

			// ── Picking a value writes the frontmatter ──
			await openSheetOn('Task A');
			await page().tap(await sheetOptionPoint('Done'));
			await page().waitFor(() => app.metadataCache.getCache('Tasks/Task A.md')?.frontmatter?.status === 'Done');
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));
			expect((await frontmatter(page(), 'Tasks/Task A.md')).status).toBe('Done');

			// ── has-chip: the chip hides the native editor until the value is cleared ──
			const chip = await page().evaluate(() => {
				const row = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .bases-tr'))
					.find(r => r.querySelector('.internal-link')?.textContent?.trim() === 'Task A');
				const cell = row?.querySelector<HTMLElement>('.notional-select-cell');
				const ce = cell?.querySelector<HTMLElement>('[contenteditable]');
				return {
					hasChip: cell?.classList.contains('has-chip') ?? false,
					editorDisplay: ce ? getComputedStyle(ce).display : null,
				};
			});
			expect(chip).toEqual({ hasChip: true, editorDisplay: 'none' });
			await openSheetOn('Task A');
			await page().tap(await sheetOptionPoint('Clear'));
			// Clearing writes an empty value: the frontmatter key stays, the chip goes
			await page().waitFor(() => !app.metadataCache.getCache('Tasks/Task A.md')?.frontmatter?.status);
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));
			await page().waitFor(() => {
				const row = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .bases-tr'))
					.find(r => r.querySelector('.internal-link')?.textContent?.trim() === 'Task A');
				const cell = row?.querySelector<HTMLElement>('.notional-select-cell');
				return !!cell && !cell.classList.contains('has-chip');
			});
			expect(await page().evaluate(() => {
				const row = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .bases-tr'))
					.find(r => r.querySelector('.internal-link')?.textContent?.trim() === 'Task A');
				return row?.querySelector<HTMLElement>('.notional-select-cell')?.classList.contains('has-chip') ?? false;
			})).toBe(false);
			await setStatus('Task A', 'Not started');
			
			// ── Double tap edits inline, a single tap after the window opens the sheet ──
			const cell = await selectCellPoint('Task C');
			await page().tap(cell);
			await sleep(120);
			await page().tap(cell);
			await sleep(500);
			const doubleTap = await page().evaluate(() => {
				const el = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .bases-tr'))
					.find(r => r.querySelector('.internal-link')?.textContent?.trim() === 'Task C')
					?.querySelector<HTMLElement>('.notional-select-cell');
				return {
					sheet: !!document.querySelector('.notional-select-bottom-sheet'),
					dropdown: !!document.querySelector('.notional-select-dropdown'),
					editing: el?.classList.contains('is-editing') ?? false,
				};
			});
			expect(doubleTap).toMatchObject({ sheet: false, dropdown: false, editing: true });
			await page().press('Escape');
			await sleep(400);
			await page().tap(cell);
			await page().waitFor(() => !!document.querySelector('.notional-select-bottom-sheet.is-visible'));
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));


			// ── Note property chip: single tap sheet, double tap inline ──
			await openFile(page(), 'Tasks/Task B.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Tasks/Task B.md', mode: 'source' }, active: true });
			});
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .metadata-property.notional-select-note-property'));
			// The properties panel starts collapsed on a phone. The synthesized touch click on
			// Obsidian's heading is swallowed by the editor (it only focuses it): click, then
			// fold the panel open through the heading when the click did not toggle it.
			const heading = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .metadata-properties-heading');
				const rect = el?.getBoundingClientRect();
				return rect && rect.height ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().click(heading);
			await sleep(300);
			await page().evaluate(() => {
				if (document.querySelector('.workspace-leaf.mod-active .metadata-container')?.classList.contains('is-collapsed')) {
					document.querySelector<HTMLElement>('.workspace-leaf.mod-active .metadata-properties-heading')?.click();
				}
			});
			await page().waitFor(() => !document.querySelector('.workspace-leaf.mod-active .metadata-container')?.classList.contains('is-collapsed'));
			await sleep(400);
			const propPoint = await page().waitFor(() => {
				// The value area is what the tap handler watches (not the property's label)
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .metadata-property.notional-select-note-property .metadata-property-value');
				if (!el) return null;
				el.scrollIntoView({ block: 'center' });
				const rect = el.getBoundingClientRect();
				const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
				// Late icon/breadcrumb layout must not move the point under the finger
				return document.elementFromPoint(point.x, point.y)?.closest('.metadata-property.notional-select-note-property') ? point : null;
			});
			await page().tap(propPoint);
			await page().waitFor(() => !!document.querySelector('.notional-select-bottom-sheet.is-visible'));
			const noteSheet = await page().evaluate(() => document.querySelectorAll('.notional-select-bottom-sheet').length);
			expect(noteSheet).toBe(1);
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));

			await page().tap(propPoint);
			await sleep(120);
			await page().tap(propPoint);
			await sleep(500);
			const noteDouble = await page().evaluate(() => ({
				sheet: !!document.querySelector('.notional-select-bottom-sheet'),
				editing: document.querySelector('.workspace-leaf.mod-active .metadata-property.notional-select-note-property')?.classList.contains('is-editing') ?? false,
			}));
			expect(noteDouble).toEqual({ sheet: false, editing: true });
			await page().press('Escape');

			// ── Dismissal of a picker opened by the board, with select-property off ──
			await setFeature(page(), 'select-property', false);
			try {
				await createFile(page(), PICKER_BASE, PICKER_BASE_CONTENT);
				await createFile(page(), 'MobilePicker/Card.md', '---\nkind: A\nstatus: In progress\n---\n');
				await openBoard(PICKER_BASE);
				const chipPoint = await page().waitFor(() => {
					const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board-prop-editable');
					if (!el || el.offsetParent === null) return null;
					el.scrollIntoView({ block: 'center', inline: 'center' });
					const rect = el.getBoundingClientRect();
					return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
				});
				await page().tap(chipPoint);
				await sleep(800);
				await page().waitFor(() => !!document.querySelector('.notional-select-bottom-sheet.is-visible'));
				await page().tap({ x: 20, y: 20 });
				await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));
				await page().tap(chipPoint);
				await page().waitFor(() => !!document.querySelector('.notional-select-bottom-sheet.is-visible'));
				await page().press('Escape');
				await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));
			} finally {
				await setFeature(page(), 'select-property', true);
			}

			// ── title-mention: a table row whose title is a mention alone gets its Open button ──
			await page().evaluate(async () => {
				const folder = 'Tasks';
				if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
			});
			await createFile(page(), 'Tasks/@Alpha.md', '---\nmentions:\n  - "[[Alpha]]"\n---\n');
			await page().waitFor(() => !!app.metadataCache.getCache('Tasks/@Alpha.md')?.frontmatterLinks?.length);
			await openTable();
			const openButton = await page().waitFor(() => {
				const cell = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .bases-table-cell:has(> .notional-mention-open)');
				const button = cell?.querySelector<HTMLElement>('.notional-mention-open');
				if (!cell || !button || button.offsetParent === null) return null;
				button.scrollIntoView({ block: 'center', inline: 'center' });
				return {
					point: { x: button.getBoundingClientRect().x + button.getBoundingClientRect().width / 2, y: button.getBoundingClientRect().y + button.getBoundingClientRect().height / 2 },
					paddingRight: getComputedStyle(cell).paddingRight,
				};
			});
			expect(openButton.paddingRight).toBe('72px');
			await page().tap(openButton.point);
			await page().waitFor(() => app.workspace.getActiveFile()?.path === 'Tasks/@Alpha.md');

			// ── Landscape phone (844×390): sheet when Platform.isPhone, dropdown otherwise ──
			await closePickers();
			await setMobileViewport(page(), LANDSCAPE_PHONE_VIEWPORT);
			// The layout rebuilds on the resize: let it settle before opening the view
			await sleep(800);
			await openTable();
			await sleep(600);
			await page().tap(await visibleSelectCellPoint());
			const landscape = await page().waitFor(() => {
				if (document.querySelector('.notional-select-bottom-sheet.is-visible')) return 'sheet';
				if (document.querySelector('.notional-select-dropdown.is-visible')) return 'dropdown';
				return null;
			});
			notes.push({
				id: 'platform-is-phone',
				ok: landscape === 'sheet',
				detail: {
					landscapePicker: landscape,
					note: 'Platform.isPhone is true under the phone emulation: 844×390 still gets the sheet (a real tablet would need a phone:false emulation)',
				},
			});
			expect(landscape).toBe('sheet');
			await page().press('Escape');

			// ── Tablet (1024×768, touch): dropdown, search field not focused then tappable ──
			// Restart the emulation without the phone flag: Platform.isPhone is decided at
			// load, and only then is a wide touch viewport a tablet
			await emulateMobile(page(), { phone: false });
			await setMobileViewport(page(), TABLET_VIEWPORT);
			await sleep(800);
			const tabletState = await mobileState(page());
			expect(tabletState).toMatchObject({ mobile: true, tablet: true, phone: false });
			await openTable();
			await sleep(600);
			await page().tap(await visibleSelectCellPoint());
			await page().waitFor(() => !!document.querySelector('.notional-select-dropdown.is-visible'));
			const tablet = await page().evaluate(() => ({
				sheet: !!document.querySelector('.notional-select-bottom-sheet'),
				focused: document.activeElement?.classList.contains('notional-select-input') ?? false,
				inputFontSize: getComputedStyle(document.querySelector<HTMLElement>('.notional-select-dropdown .notional-select-input')!).fontSize,
			}));
			expect(tablet).toMatchObject({ sheet: false, focused: false });
			const inputPoint = await page().waitFor(() => {
				const rect = document.querySelector('.notional-select-dropdown .notional-select-input')?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().tap(inputPoint);
			const focused = await page().evaluate(() => ({
				focused: document.activeElement?.classList.contains('notional-select-input') ?? false,
				open: !!document.querySelector('.notional-select-dropdown.is-visible'),
			}));
			expect(focused).toEqual({ focused: true, open: true });
			expect(tablet.inputFontSize).toBe('16px');
			notes.push({ id: 'tablet-dropdown', ok: true, detail: tablet });

			// Scrolling the view closes the dropdown
			await page().evaluate(() => {
				document.querySelector('.workspace-leaf.mod-active')?.dispatchEvent(new Event('scroll'));
			});
			await page().waitFor(() => !document.querySelector('.notional-select-dropdown'));
			await setMobileViewport(page(), PHONE_VIEWPORT);

			notes.push({
				id: 'emulation-limits',
				ok: true,
				detail: {
					platformIsPhone: 'true under the phone emulation: 844×390 still opens the sheet; the tablet dropdown needs emulateMobile(page, { phone: false })',
					propertiesPanel: 'Obsidian opens a note with Properties collapsed on a phone; the spec expands it through the heading (a synthesized touch click only focuses it)',
					boardPicker: 'the fixture Board shows no properties, so the dismissal case builds MobilePicker/Picker.base with status visible, grouped by note.kind',
				},
			});
			notes.push({
				id: 'known-issue',
				ok: false,
				detail: {
					behavior: 'after an inline edit in a base, a later picker write no longer re-renders the select cells',
					expected: 'after clearing the value, the cell loses has-chip (steps: has-chip)',
					observed: 'has-chip stays on the cell; the observer re-attached after the inline edit scans note properties only',
					cause: 'src/features/select-property/select-property.ts (enterInlineEdit, startObserving(container, () => markNoteProperties(...)))',
				},
			});
		});
	}, 180_000);

	it.skip('board: long-press menu, select/delete, touch drag, column cap and edge swipe', async () => {
		await underPhone(async () => {
			await openBoard();
			const board = await page().evaluate(() => ({
				columns: Array.from(document.querySelectorAll('.workspace-leaf.mod-active .notional-board-column-header'))
					.map(h => h.querySelector('.notional-board-column-chip')?.textContent?.trim() ?? null),
				cards: document.querySelectorAll('.workspace-leaf.mod-active .notional-board-card').length,
			}));
			expect(board.cards).toBeGreaterThan(0);
			expect(board.columns).toEqual(expect.arrayContaining(['Not started', 'In progress', 'Done']));
			await screenshot('04-board.png');

			// ── Long press opens the card menu, stays open, opens no note ──
			const taskB = await cardPoint('Task B');
			await page().waitFor(() => !!document.querySelector('.menu'));
			const menuOpen = await page().evaluate(() => ({
				menus: document.querySelectorAll('.menu').length,
				items: Array.from(document.querySelectorAll('.menu .menu-item')).map(i => i.textContent?.trim()),
				ghost: document.querySelectorAll('.notional-board-ghost').length,
				active: app.workspace.getActiveFile()?.path ?? null,
			}));
			expect(menuOpen).toMatchObject({ menus: 1, ghost: 0, active: 'Tasks/Tasks.base' });
			expect(menuOpen.items).toContain('Select');
			await screenshot('11-card-menu.png');
			await sleep(500);
			expect(await page().evaluate(() => document.querySelectorAll('.menu').length)).toBe(1);

			// ── Select: the card and the touch delete bar ──
			await page().tap(await menuItemPoint('Select'));
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-board-card[data-path="Tasks/Task B.md"].is-selected'));
			const selection = await page().evaluate(() => {
				const bar = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board-selection-bar');
				const del = bar?.querySelector<HTMLElement>('.notional-board-selection-delete');
				return {
					hasSelection: bar?.classList.contains('has-selection') ?? false,
					display: bar ? getComputedStyle(bar).display : null,
					deleteVisible: !!del && del.offsetParent !== null,
				};
			});
			expect(selection).toEqual({ hasSelection: true, display: 'flex', deleteVisible: true });

			// A second long press now offers Deselect
			await page().longPress(taskB, 700);
			await page().waitFor(() => !!document.querySelector('.menu'));
			expect(await page().waitFor(() => {
				const item = Array.from(document.querySelectorAll('.menu .menu-item')).find(el => el.textContent?.trim() === 'Deselect');
				return item ? 'Deselect' : null;
			})).toBe('Deselect');
			await page().tap(await menuItemPoint('Deselect'));
			await page().waitFor(() => !document.querySelector('.workspace-leaf.mod-active .notional-board-card[data-path="Tasks/Task B.md"].is-selected'));
			expect(await page().evaluate(() => document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board-selection-bar')?.classList.contains('has-selection'))).toBe(false);

			// ── Delete the selection from the touch bar ──
			await createFile(page(), 'Tasks/Delete card.md', '---\nstatus: Not started\n---\n');
			await openBoard();
			await page().longPress(await cardPoint('Delete card'), 700);
			await page().tap(await menuItemPoint('Select'));
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-board-card[data-path="Tasks/Delete card.md"].is-selected'));
			await page().tap('.workspace-leaf.mod-active [aria-label="Delete selected notes"]');
			await page().waitFor(() => !!document.querySelector('.modal-container'));
			await page().tap('.modal-button-container button.mod-warning');
			await page().waitFor(() => !app.vault.getAbstractFileByPath('Tasks/Delete card.md'));
			expect(await exists(page(), 'Tasks/Delete card.md')).toBe(false);

			// ── Touch drag: hold, then move a card to another column ──
			await createFile(page(), 'Tasks/Drag card.md', '---\nstatus: Not started\n---\n');
			await openBoard();
			const start = await cardPoint('Drag card');
			const target = await page().waitFor(() => {
				const column = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .notional-board-column'))
					.find(c => c.querySelector('.notional-board-column-chip')?.textContent?.trim() === 'In progress');
				const rect = column?.querySelector('.notional-board-column-cards')?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + 12 } : null;
			});
			await page().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x, y: start.y, id: 0, radiusX: 1, radiusY: 1, force: 1 }] });
			await sleep(450);
			expect(await page().evaluate(() => document.querySelectorAll('.notional-board-ghost').length)).toBe(0);
			await page().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + 12, y: start.y, id: 0, radiusX: 1, radiusY: 1, force: 1 }] });
			await sleep(80);
			expect(await page().evaluate(() => document.querySelectorAll('.notional-board-ghost').length)).toBeGreaterThan(0);
			for (let i = 2; i <= 8; i++) {
				await page().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + ((target.x - start.x) * i) / 8, y: start.y + ((target.y - start.y) * i) / 8, id: 0, radiusX: 1, radiusY: 1, force: 1 }] });
				await sleep(30);
			}
			await page().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			await page().waitFor(() => app.metadataCache.getCache('Tasks/Drag card.md')?.frontmatter?.status === 'In progress');
			await sleep(500);
			expect(await activePath(page())).toBe('Tasks/Tasks.base');

			// ── Column width: a saved 480 px, and the phone cap when Platform.isPhone ──
			await createFile(page(), WIDTH_BASE, WIDTH_BASE_CONTENT);
			await createFile(page(), 'Mobile/Width/Card.md', '---\nstatus: Done\n---\n');
			await openBoard(WIDTH_BASE);
			const width390 = await page().waitFor(() => {
				const root = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board');
				const value = root ? getComputedStyle(root).getPropertyValue('--notional-board-column-width').trim() : '';
				return value || null;
			});
			notes.push({
				id: 'board-column-width',
				ok: width390 === '480px',
				detail: { width390, note: '350px would mean Platform.isPhone is true in the emulation (480 − 40 margin capped at 390 − 40)' },
			});
			expect(width390).toBe('480px');
			await setMobileViewport(page(), LANDSCAPE_PHONE_VIEWPORT);
			await sleep(300);
			const width844 = await page().evaluate(() => {
				const root = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board');
				return root ? getComputedStyle(root).getPropertyValue('--notional-board-column-width').trim() : '';
			});
			expect(width844).toBe('480px');
			await setMobileViewport(page(), PHONE_VIEWPORT);
			await sleep(300);

			// ── An edge swipe at the left edge does not open the drawers ──
			await openBoard();
			await page().evaluate(() => {
				const root = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-board');
				if (root) root.scrollLeft = 0;
			});
			await page().swipe({ x: 12, y: 200 }, { x: 320, y: 200 });
			await sleep(300);
			expect(await page().evaluate(() => Array.from(document.querySelectorAll('.workspace-drawer'))
				.filter(el => (el as HTMLElement).offsetParent !== null).length)).toBe(0);
		});
	}, 180_000);

	it.skip('timeline: phone layout, menu, select/delete, touch reorder, resize and two-step create', async () => {
		await underPhone(async () => {
			await openTimeline();
			await sleep(400);
			await screenshot('05-timeline.png');
			expect(await page().evaluate(() => document.querySelectorAll('.workspace-leaf.mod-active .notional-timeline-bar').length)).toBeGreaterThan(0);

			// ── Phone layout: a fresh view starts with the list collapsed ──
			const collapsed = await page().evaluate(() => ({
				sidebar: document.querySelector('.workspace-leaf.mod-active .notional-timeline-canvas')?.classList.contains('has-sidebar') ?? true,
				cells: document.querySelectorAll('.workspace-leaf.mod-active .notional-timeline-sidebar-cell').length,
				showList: !!document.querySelector('.workspace-leaf.mod-active button[aria-label="Show list"]'),
			}));
			expect(collapsed).toEqual({ sidebar: false, cells: 0, showList: true });
			await page().tap('.workspace-leaf.mod-active button[aria-label="Show list"]');
			await page().waitFor(() => document.querySelector('.workspace-leaf.mod-active .notional-timeline-canvas')?.classList.contains('has-sidebar'));
			expect(await page().evaluate(() => document.querySelectorAll('.workspace-leaf.mod-active .notional-timeline-sidebar-cell').length)).toBeGreaterThan(0);
			await page().tap('.workspace-leaf.mod-active .notional-timeline-collapse-btn');
			await page().waitFor(() => !document.querySelector('.workspace-leaf.mod-active .notional-timeline-canvas')?.classList.contains('has-sidebar'));
			await page().tap('.workspace-leaf.mod-active button[aria-label="Show list"]');
			await page().waitFor(() => document.querySelector('.workspace-leaf.mod-active .notional-timeline-canvas')?.classList.contains('has-sidebar'));

			// ── Locate stays visible without hover on touch ──
			const locate = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-locate');
				return el ? getComputedStyle(el).opacity : null;
			});
			expect(locate).toBe('1');

			// ── Long press on a list title opens its menu, without opening the note ──
			const activeBefore = await activePath(page());
			const titlePoint = await page().waitFor(() => {
				const el = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .notional-timeline-sidebar-title'))
					.find(t => t.textContent?.includes('Task A'));
				const rect = el?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().longPress(titlePoint, 700);
			await page().waitFor(() => !!document.querySelector('.menu'));
			expect(await page().evaluate(() => Array.from(document.querySelectorAll('.menu .menu-item')).map(i => i.textContent?.trim())))
				.toContain('Rename');
			expect(await activePath(page())).toBe(activeBefore);
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.menu'));

			// ── Bar menu, select then delete from the toolbar ──
			await createFile(page(), 'Tasks/Timeline delete.md', '---\nstatus: Done\nstart: 2026-11-03\nend: 2026-11-04\n---\n');
			await openTimeline();
			const deleteBar = await barPoint('Timeline delete');
			await page().longPress(deleteBar, 700);
			await page().waitFor(() => !!document.querySelector('.menu'));
			expect(await page().evaluate(() => Array.from(document.querySelectorAll('.menu .menu-item')).map(i => i.textContent?.trim())))
				.toContain('Select');
			expect(await activePath(page())).toBe('Tasks/Tasks.base');
			await page().tap(await menuItemPoint('Select'));
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-timeline-bar[data-path="Tasks/Timeline delete.md"].is-selected'));
			const selection = await page().evaluate(() => {
				const del = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-toolbar-delete');
				const shortcut = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-selection-hint-shortcut');
				const hint = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-selection-hint');
				return {
					deleteVisible: !!del && getComputedStyle(del).display !== 'none',
					shortcutDisplay: shortcut ? getComputedStyle(shortcut).display : null,
					hint: hint?.textContent?.trim() ?? '',
				};
			});
			expect(selection).toMatchObject({ deleteVisible: true, shortcutDisplay: 'none' });
			expect(selection.hint.startsWith('1 selected')).toBe(true);
			await page().tap('.workspace-leaf.mod-active .notional-timeline-toolbar-delete');
			await page().waitFor(() => !!document.querySelector('.modal-container'));
			await page().tap('.modal-button-container button.mod-warning');
			await page().waitFor(() => !app.vault.getAbstractFileByPath('Tasks/Timeline delete.md'));
			expect(await exists(page(), 'Tasks/Timeline delete.md')).toBe(false);

			// ── Touch reorder: hold, then drag a bar down past another row ──
			await createFile(page(), REORDER_BASE, REORDER_BASE_CONTENT);
			await createFile(page(), 'MobileReorder/Order A.md', '---\nstart: 2026-12-01\nend: 2026-12-02\n---\n');
			await createFile(page(), 'MobileReorder/Order B.md', '---\nstart: 2026-12-01\nend: 2026-12-02\n---\n');
			await openTimeline(REORDER_BASE);
			const orderBar = await barPoint('Order A');
			await page().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: orderBar.x, y: orderBar.y, id: 0, radiusX: 1, radiusY: 1, force: 1 }] });
			await sleep(600);
			const duringHold = await page().evaluate(() => ({
				ghost: document.querySelectorAll('.notional-timeline-ghost').length,
				tooltip: document.querySelectorAll('.notional-timeline-tooltip').length,
			}));
			expect(duringHold).toEqual({ ghost: 0, tooltip: 0 });
			for (const dy of [6, 20, 34, 42]) {
				await page().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: orderBar.x, y: orderBar.y + dy, id: 0, radiusX: 1, radiusY: 1, force: 1 }] });
				await sleep(40);
			}
			await page().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			const order = await page().waitFor(() => {
				const a = app.metadataCache.getCache('MobileReorder/Order A.md')?.frontmatter?.['timeline-order'];
				const b = app.metadataCache.getCache('MobileReorder/Order B.md')?.frontmatter?.['timeline-order'];
				return typeof a === 'number' && typeof b === 'number' ? { a, b } : null;
			});
			expect(order.a).not.toBe(order.b);
			await sleep(500);
			expect(await activePath(page())).toBe(REORDER_BASE);

			// ── Resize: in the hour zoom, drag the end grip by 30 minutes ──
			await createFile(page(), HOUR_BASE, HOUR_BASE_CONTENT);
			await createFile(page(), 'MobileHour/Event.md', `---\nwhen: ${today()}T10:00\nuntil: ${today()}T11:00\n---\n`);
			await openTimeline(HOUR_BASE);
			const grip = await page().waitFor(() => {
				const bar = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .notional-timeline-bar'))
					.find(b => b.textContent?.includes('Event'));
				const handle = bar?.querySelector<HTMLElement>('.notional-timeline-handle--end');
				if (!handle) return null;
				handle.scrollIntoView({ block: 'center', inline: 'center' });
				return {
					point: { x: handle.getBoundingClientRect().x + handle.getBoundingClientRect().width / 2, y: handle.getBoundingClientRect().y + handle.getBoundingClientRect().height / 2 },
					opacity: getComputedStyle(handle, '::after').opacity,
				};
			});
			expect(grip.opacity).toBe('1');
			await page().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: grip.point.x, y: grip.point.y, id: 0, radiusX: 1, radiusY: 1, force: 1 }] });
			await sleep(600);
			for (const dx of [10, 28]) {
				await page().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: grip.point.x + dx, y: grip.point.y, id: 0, radiusX: 1, radiusY: 1, force: 1 }] });
				await sleep(50);
			}
			await page().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			const resized = await page().waitFor(() => {
				const until = app.metadataCache.getCache('MobileHour/Event.md')?.frontmatter?.until;
				return String(until).includes('T') ? String(until) : null;
			});
			expect(resized).toBe(`${today()}T11:30`);

			// ── Two-step create: first tap shows a ghost, its own tap creates the note ──
			await createFile(page(), CREATE_BASE, CREATE_BASE_CONTENT);
			await openBase(page(), CREATE_BASE, 'Timeline');
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-timeline-row-new .notional-timeline-track'));
			const track = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-row-new .notional-timeline-track');
				const line = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-today-line');
				if (!el || !line) return null;
				const rect = el.getBoundingClientRect();
				return { x: line.getBoundingClientRect().x, y: rect.y + rect.height / 2 };
			});
			const countBefore = await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length);
			await page().tap(track);
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible'));
			expect(await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length)).toBe(countBefore);
			const ghost = await page().waitFor(() => {
				const rect = document.querySelector('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible')?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().tap(ghost);
			const created = await page().waitFor(() => app.vault.getMarkdownFiles().find((f: { path: string }) => f.path.startsWith('MobileCreate/'))?.path ?? null);
			expect(created).toBeTruthy();
			expect((await frontmatter(page(), created)).start).toBe(today());
			expect(await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length)).toBe(countBefore + 1);

			// A tap elsewhere moves the ghost without creating; Escape hides it
			await page().tap(track);
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible'));
			const before = await page().evaluate(() => document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible')?.style.left);
			await sleep(100);
			await page().tap({ x: track.x + 2 * 24, y: track.y });
			await sleep(200);
			const after = await page().evaluate(() => document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible')?.style.left);
			expect(after).not.toBe(before);
			expect(await page().evaluate(() => app.vault.getMarkdownFiles().filter((f: { path: string }) => f.path.startsWith('MobileCreate/')).length)).toBe(countBefore + 1);
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.workspace-leaf.mod-active .notional-timeline-ghost.is-visible'));
		});
	}, 240_000);

	it.skip('folder notes and bases: folder toggle/open, inline breadcrumb, database title', async () => {
		await underPhone(async () => {
			// ── Inline breadcrumb: rendered above the title while the header is hidden ──
			await createFile(page(), 'Projects/Alpha/Note.md', '# Note\n');
			await openFile(page(), 'Projects/Alpha/Note.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Projects/Alpha/Note.md', mode: 'preview' }, active: true });
			});
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .markdown-reading-view'));
			const row = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-breadcrumb-row');
				if (!el || el.dataset.notionalPath !== 'Projects/Alpha/Note.md') return null;
				return {
					segments: Array.from(el.querySelectorAll('.view-header-breadcrumb')).map(c => c.textContent?.trim()),
					headerDisplay: getComputedStyle(document.querySelector('.workspace-leaf.mod-active .view-header-title-container')!).display,
					next: el.nextElementSibling?.className ?? '',
				};
			});
			expect(row.segments).toEqual(['Projects', 'Alpha']);
			expect(row.headerDisplay).toBe('none');
			expect(row.next).toMatch(/notional-icon-area|inline-title/);
			await screenshot('10-note-breadcrumb.png');
			await page().tap('.workspace-leaf.mod-active .notional-breadcrumb-row .view-header-breadcrumb');
			await page().waitFor(() => app.workspace.getActiveFile()?.path === 'Projects/Projects.md');

			// Live preview renders the same row
			await openFile(page(), 'Projects/Alpha/Note.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Projects/Alpha/Note.md', mode: 'source' }, active: true });
			});
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .notional-breadcrumb-row'));

			// Duplicate segment of a folder note is hidden inside the row too
			await openFile(page(), 'Projects/Alpha/Alpha.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Projects/Alpha/Alpha.md', mode: 'preview' }, active: true });
			});
			const duplicate = await page().waitFor(() => {
				const rowEl = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-breadcrumb-row');
				if (rowEl?.dataset.notionalPath !== 'Projects/Alpha/Alpha.md') return null;
				const crumbs = Array.from(rowEl.querySelectorAll('.view-header-breadcrumb'));
				const last = crumbs[crumbs.length - 1];
				if (!last) return null;
				return { duplicate: last.classList.contains('notional-breadcrumb-duplicate'), display: getComputedStyle(last).display };
			});
			expect(duplicate).toEqual({ duplicate: true, display: 'none' });

			// A root file has no row
			await openFile(page(), 'Home.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Home.md', mode: 'preview' }, active: true });
			});
			await sleep(400);
			expect(await page().evaluate(() => document.querySelectorAll('.workspace-leaf.mod-active .notional-breadcrumb-row').length)).toBe(0);

			// Feature off leaves no row
			await setFeature(page(), 'breadcrumb-nav', false);
			await openFile(page(), 'Projects/Alpha/Note.md');
			await sleep(400);
			expect(await page().evaluate(() => document.querySelectorAll('.notional-breadcrumb-row').length)).toBe(0);
			await setFeature(page(), 'breadcrumb-nav', true);

			// ── File explorer drawer: folder toggle, then folder note ──
			await page().evaluate(async () => {
				if (!app.vault.getAbstractFileByPath('No Note')) await app.vault.createFolder('No Note');
				app.commands.executeCommandById('file-explorer:open');
			});
			const folderPoint = await page().waitFor(() => {
				const title = document.querySelector<HTMLElement>('.workspace-drawer .nav-folder-title[data-path="No Note"] .nav-folder-title-content');
				if (!title || title.offsetParent === null) return null;
				const rect = title.getBoundingClientRect();
				return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await sleep(300);
			await screenshot('09-explorer.png');
			await page().tap(folderPoint);
			await page().waitFor(() => !!document.querySelector('.workspace-drawer .nav-folder-title[data-path="No Note"]')?.closest('.nav-folder')?.classList.contains('is-collapsed'));
			await page().tap(folderPoint);
			await page().waitFor(() => !document.querySelector('.workspace-drawer .nav-folder-title[data-path="No Note"]')?.closest('.nav-folder')?.classList.contains('is-collapsed'));
			// The chevron still folds
			const chevron = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-drawer .nav-folder-title[data-path="No Note"] .collapse-icon');
				const rect = el?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().tap(chevron);
			await page().waitFor(() => !!document.querySelector('.workspace-drawer .nav-folder-title[data-path="No Note"]')?.closest('.nav-folder')?.classList.contains('is-collapsed'));
			await page().tap(chevron);

			// Tapping a folder that has a note opens it
			const tasksFolder = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-drawer .nav-folder-title[data-path="Tasks"] .nav-folder-title-content');
				if (!el || el.offsetParent === null) return null;
				const rect = el.getBoundingClientRect();
				return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().tap(tasksFolder);
			await page().waitFor(() => app.workspace.getActiveFile()?.path === 'Tasks/Tasks.base');
			await page().evaluate(() => { app.workspace.leftSplit.collapse(); });

			// ── Database header: attributes, then a focus/blur rename of base and folder ──
			await openTable();
			const titleAttrs = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-db-title');
				if (!el) return null;
				return {
					autocapitalize: el.getAttribute('autocapitalize'),
					autocorrect: el.getAttribute('autocorrect'),
					autocomplete: el.getAttribute('autocomplete'),
					enterkeyhint: el.getAttribute('enterkeyhint'),
					role: el.getAttribute('role'),
					label: el.getAttribute('aria-label'),
				};
			});
			expect(titleAttrs).toEqual({
				autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', enterkeyhint: 'done', role: 'textbox', label: 'Database name',
			});
			await screenshot('03-base-table.png');

			// ── Sticky base toolbar on a scrolled phone view (does the DB header cover it?) ──
			await createFile(page(), 'MobileScroll/Scroll.base', 'filters:\n  and:\n    - file.inFolder("MobileScroll")\nviews:\n  - type: table\n    name: Table\n');
			for (let i = 0; i < 30; i++) {
				await createFile(page(), `MobileScroll/Row ${String(i).padStart(2, '0')}.md`, `---\nvalue: row ${i}\n---\n`);
			}
			await openTable('MobileScroll/Scroll.base');
			await page().evaluate(() => {
				const view = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .view-content');
				if (view) view.scrollTop = 500;
			});
			await sleep(300);
			const stickyProbe = await page().evaluate(() => {
				const view = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .view-content')!;
				const header = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .bases-header')!;
				const db = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-db-header')!;
				const style = getComputedStyle(header);
				const headerRect = header.getBoundingClientRect();
				const dbRect = db.getBoundingClientRect();
				const topAtHeader = document.elementFromPoint(headerRect.left + headerRect.width / 2, headerRect.top + 2);
				return {
					scrollTop: view.scrollTop,
					position: style.position,
					top: style.top,
					basesHeaderRect: { top: headerRect.top, bottom: headerRect.bottom, height: headerRect.height },
					dbHeaderRect: { top: dbRect.top, bottom: dbRect.bottom, height: dbRect.height },
					covered: headerRect.top < dbRect.bottom,
					topElementInDbHeader: !!topAtHeader?.closest('.notional-db-header'),
				};
			});
			notes.push({ id: 'bases-header-scrolled', ok: !stickyProbe.covered, detail: stickyProbe });
			await screenshot('14-bases-header-scrolled.png');

			await createFile(page(), 'Renames/Renames.base', 'views:\n  - type: table\n    name: Table\n');
			await openBase(page(), 'Renames/Renames.base', 'Table');
			const titlePoint = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-db-title');
				if (!el) return null;
				const rect = el.getBoundingClientRect();
				return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().tap(titlePoint);
			expect(await page().evaluate(() => document.activeElement?.classList.contains('notional-db-title'))).toBe(true);
			await page().evaluate(() => {
				const el = document.querySelector('.workspace-leaf.mod-active .notional-db-title')!;
				const range = document.createRange();
				range.selectNodeContents(el);
				const selection = getSelection()!;
				selection.removeAllRanges();
				selection.addRange(range);
			});
			await page().type('Side projects');
			await page().tap('.workspace-leaf.mod-active .bases-header');
			await page().waitFor(() => !!app.vault.getAbstractFileByPath('Side projects/Side projects.base'));
			expect(await exists(page(), 'Renames/Renames.base')).toBe(false);

			// ── Landscape compact: the phone header stays sticky, its title 20px ──
			await setMobileViewport(page(), LANDSCAPE_PHONE_VIEWPORT);
			await openTable();
			const landscapeHeader = await page().evaluate(() => {
				const header = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-db-header')!;
				const title = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-db-title')!;
				const style = getComputedStyle(header);
				return { position: style.position, paddingTop: style.paddingTop, titleSize: getComputedStyle(title).fontSize };
			});
			expect(landscapeHeader).toEqual({ position: 'sticky', paddingTop: '8px', titleSize: '20px' });
			await setMobileViewport(page(), PHONE_VIEWPORT);
		});
	}, 180_000);

	it.skip('icons and tag colors: touch add button, mobile picker, metrics, drag close and tag long press', async () => {
		await underPhone(async () => {
			// ── Page header: "Add icon" without hover, above the title ──
			await openFile(page(), 'Home.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Home.md', mode: 'preview' }, active: true });
			});
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .markdown-reading-view'));
			const addButton = await page().waitFor(() => {
				const button = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-icon-area .notional-add-icon-btn--touch-device');
				if (!button || button.offsetParent === null) return null;
				const title = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .inline-title');
				const style = getComputedStyle(button);
				const rect = button.getBoundingClientRect();
				return {
					point: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
					opacity: style.opacity,
					pointerEvents: style.pointerEvents,
					aboveTitle: !title || rect.bottom <= title.getBoundingClientRect().top,
				};
			});
			expect(addButton).toMatchObject({ opacity: '0.5', pointerEvents: 'auto', aboveTitle: true });
			await page().tap(addButton.point);
			await page().waitFor(() => !!document.querySelector('.notional-icon-picker.is-mobile.is-visible'));
			const picker = await page().evaluate(() => {
				const handle = document.querySelector<HTMLElement>('.notional-picker-drag-handle');
				const tab = document.querySelector<HTMLElement>('.notional-picker-tab');
				const search = document.querySelector<HTMLElement>('.notional-picker-search');
				const option = document.querySelector<HTMLElement>('.notional-icon-option');
				const optionRect = option?.getBoundingClientRect();
				const searchStyle = search ? getComputedStyle(search) : null;
				return {
					handle: !!handle && handle.getBoundingClientRect().height > 0,
					handleRect: handle?.getBoundingClientRect().height ?? 0,
					tabHeight: tab?.getBoundingClientRect().height ?? 0,
					option: optionRect && { width: optionRect.width, height: optionRect.height },
					searchFontSize: searchStyle?.fontSize ?? null,
				};
			});
			expect(picker.handle).toBe(true);
			expect(picker.handleRect).toBeGreaterThanOrEqual(40);
			expect(picker.tabHeight).toBeGreaterThanOrEqual(40);
			expect(picker.option?.width).toBeGreaterThanOrEqual(44);
			expect(picker.option?.height).toBeGreaterThanOrEqual(44);
			expect(picker.searchFontSize).toBe('16px');
			await screenshot('12-icon-picker.png');

			// Emoji tab: 44px options too
			await page().tap('.notional-icon-picker .notional-picker-tab[data-tab="emoji"]');
			const emoji = await page().waitFor(() => {
				const rect = document.querySelector('.notional-icon-picker .notional-emoji-option')?.getBoundingClientRect();
				return rect ? { width: rect.width, height: rect.height } : null;
			});
			expect(emoji.width).toBeGreaterThanOrEqual(44);
			expect(emoji.height).toBeGreaterThanOrEqual(44);

			// Drag the handle down: the picker closes
			const handle = await page().waitFor(() => {
				const rect = document.querySelector('.notional-icon-picker .notional-picker-drag-handle')?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			const pickerHeight = await page().evaluate(() => document.querySelector<HTMLElement>('.notional-icon-picker')?.getBoundingClientRect().height ?? 0);
			await page().swipe(handle, { x: handle.x, y: handle.y + pickerHeight * 0.5 }, { steps: 6 });
			await page().waitFor(() => !document.querySelector('.notional-icon-picker'));

			// ── Base header: same touch button, without hover ──
			await openTable();
			const baseButton = await page().waitFor(() => {
				const button = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-db-header .notional-add-icon-btn--touch-device');
				if (!button || button.offsetParent === null) return null;
				return { x: button.getBoundingClientRect().x + button.getBoundingClientRect().width / 2, y: button.getBoundingClientRect().y + button.getBoundingClientRect().height / 2 };
			});
			await page().tap(baseButton);
			await page().waitFor(() => !!document.querySelector('.notional-icon-picker.is-mobile.is-visible'));
			await page().tap({ x: 10, y: 10 });
			await page().waitFor(() => !document.querySelector('.notional-icon-picker'));

			// ── An icon on a note embedding a base keeps its area ──
			await createFile(page(), 'Mobile/Embed.md', '![[Tasks.base]]\n');
			await page().evaluate(async () => {
				const { features } = app.plugins.plugins.notionalize;
				await (features as unknown as { context: { services: { icons: { set(p: string, c: { icon: string; color: string }): Promise<void> } } } })
					.context.services.icons.set('Mobile/Embed.md', { icon: 'star', color: 'default' });
			});
			await openFile(page(), 'Mobile/Embed.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Mobile/Embed.md', mode: 'preview' }, active: true });
			});
			const embedIcon = await page().waitFor(() => {
				const area = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-icon-area.has-icon');
				if (!area) return null;
				return area.getBoundingClientRect().height;
			});
			expect(embedIcon).toBeGreaterThan(0);

			// Its picker has the Remove button (40px) and opens as the mobile sheet
			const embedIconPoint = await page().waitFor(() => {
				const icon = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-icon-area.has-icon .notional-icon-header');
				const rect = icon?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			await page().tap(embedIconPoint);
			await page().waitFor(() => !!document.querySelector('.notional-icon-picker.is-mobile.is-visible'));
			const removeHeight = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.notional-icon-picker .notional-picker-remove-btn');
				return el ? el.getBoundingClientRect().height : null;
			});
			expect(removeHeight).toBeGreaterThanOrEqual(40);
			await page().tap({ x: 10, y: 10 });
			await page().waitFor(() => !document.querySelector('.notional-icon-picker'));

			// ── Tag: a long press opens "Change color" exactly once and stays open ──
			await setColor(page(), 'project', 'blue');
			await openFile(page(), 'Home.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Home.md', mode: 'preview' }, active: true });
			});
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .markdown-reading-view a.tag'));
			const tagPoint = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .markdown-reading-view a.tag');
				const rect = el?.getBoundingClientRect();
				if (!rect) return null;
				const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
				return document.elementsFromPoint(point.x, point.y).some(e => e.classList.contains('tag')) ? point : null;
			});
			// A plain tap opens no menu
			await page().tap(tagPoint);
			await sleep(400);
			expect(await page().evaluate(() => document.querySelectorAll('.menu').length)).toBe(0);
			// Reopen the note: the tap may have opened the tag search
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Home.md', mode: 'preview' }, active: true });
			});
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .markdown-reading-view a.tag'));
			// A swipe starting on the tag opens none either
			await page().swipe(tagPoint, { x: tagPoint.x + 60, y: tagPoint.y });
			await sleep(300);
			expect(await page().evaluate(() => document.querySelectorAll('.menu').length)).toBe(0);

			await page().longPress(tagPoint, 800);
			await page().waitFor(() => !!document.querySelector('.menu'));
			await sleep(600);
			const tagMenu = await page().evaluate(() => ({
				menus: document.querySelectorAll('.menu').length,
				text: document.querySelector('.menu')?.textContent ?? '',
				colored: document.querySelector('.workspace-leaf.mod-active .markdown-reading-view a.tag')?.getAttribute('data-notion-color') ?? null,
			}));
			expect(tagMenu.menus).toBe(1);
			expect(tagMenu.text).toContain('Change color');
			expect(tagMenu.colored).toBe('blue');
			await screenshot('13-tag-menu.png');
			await page().tap(await menuItemPoint('Change color'));
			await page().waitFor(() => !!document.querySelector('.notional-color-palette-popup'));
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.notional-color-palette-popup'));
			await setColor(page(), 'project', null);
		});
	}, 180_000);

	it('misc: prettier command, touch CSS tweaks, settings and the reading/editing screens', async () => {
		await underPhone(async () => {
			// ── Prettier formats the active note on demand (no Cmd+S on a phone) ──
			await createFile(page(), 'Format/Format.md', '*   one\n');
			await openFile(page(), 'Format/Format.md');
			await page().waitFor(() => !!app.workspace.activeEditor?.editor && !!document.querySelector('.workspace-leaf.mod-active .cm-editor'));
			await page().evaluate(() => app.commands.executeCommandById('notionalize:format-active-note'));
			const formatted = await page().waitFor(async () => {
				const text = await app.vault.adapter.read('Format/Format.md') as string;
				return text === '- one\n' ? text : null;
			});
			expect(formatted).toBe('- one\n');

			// ── Bases layout tweak on a phone: the one-line row may wrap ──
			await setFeature(page(), 'tweak-bases-layout', true);
			const layout = await page().evaluate(() => {
				const item = document.body.createDiv({ cls: 'bases-list-item notional-test-probe' });
				const props = item.createDiv({ cls: 'bases-list-item-properties' });
				const style = getComputedStyle(props);
				const values = { maxHeight: style.maxHeight, overflow: style.overflow };
				item.remove();
				return values;
			});
			expect(layout).toEqual({ maxHeight: 'none', overflow: 'visible' });
			await setFeature(page(), 'tweak-bases-layout', false);

			// ── Accent tweak in the dark theme ──
			await page().evaluate(() => app.changeTheme('obsidian'));
			await setFeature(page(), 'tweak-accent', true);
			const accent = await page().evaluate(() => getComputedStyle(document.body).getPropertyValue('--interactive-accent').trim());
			expect(accent.length).toBeGreaterThan(0);
			await setFeature(page(), 'tweak-accent', false);
			await page().evaluate(() => app.changeTheme('moonstone'));

			// ── Settings: both screenshots, no horizontal overflow ──
			await page().evaluate(() => { app.setting.open(); app.setting.openTabById('notionalize'); });
			await page().waitFor(() => document.querySelectorAll('.notional-settings-feature').length > 0);
			await sleep(300);
			await screenshot('07-settings-top.png');
			const settings = await page().evaluate(() => {
				const container = document.querySelector<HTMLElement>('.vertical-tab-content');
				return {
					rows: document.querySelectorAll('.notional-settings-feature').length,
					toggles: document.querySelectorAll('.notional-settings-feature .checkbox-container').length,
					containerOverflow: !!container && container.scrollWidth > container.clientWidth,
					documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
				};
			});
			expect(settings.rows).toBeGreaterThan(0);
			expect(settings.toggles).toBeGreaterThan(0);
			expect(settings.containerOverflow).toBe(false);
			expect(settings.documentOverflow).toBe(false);
			await page().evaluate(() => {
				const container = document.querySelector<HTMLElement>('.vertical-tab-content');
				if (container) container.scrollTop = container.scrollHeight;
			});
			await sleep(300);
			await screenshot('08-settings-scrolled.png');
			await page().evaluate(() => app.setting.close());

			// ── Reading and editing screens ──
			await openFile(page(), 'Home.md');
			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Home.md', mode: 'preview' }, active: true });
			});
			await page().waitFor(() => !!document.querySelector('.workspace-leaf.mod-active .markdown-reading-view'));
			await sleep(300);
			await screenshot('01-home-reading.png');

			await page().evaluate(async () => {
				await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: 'Home.md', mode: 'source' }, active: true });
			});
			await sleep(700);
			const toolbar = await page().evaluate(() => {
				const mt = app.mobileToolbar as { wrapperEl?: HTMLElement; show?: () => void } | undefined;
				mt?.show?.();
				const el = mt?.wrapperEl;
				const rect = el?.getBoundingClientRect();
				return { connected: el?.isConnected ?? false, visible: !!rect && rect.height > 0 };
			});
			expect(toolbar).toEqual({ connected: true, visible: true });
			await screenshot('02-note-editing.png');
		});
	}, 120_000);
});
