import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RUN_DIR } from '../harness/constants';
import {
	LANDSCAPE_PHONE_VIEWPORT, PHONE_VIEWPORT, TABLET_VIEWPORT,
	emulateDesktop, emulateMobile, mobileState, setMobileViewport,
} from '../harness/mobile';
import { useObsidian } from '../harness/useObsidian';
import { createFile, frontmatter, openBase, openFile, setFeature } from '../harness/workspace';

const OUT_DIR = path.join(RUN_DIR, 'mobile');
const REPORT = path.join(OUT_DIR, 'report.json');
const BASE = 'Tasks/Tasks.base';
const ACTIVE = '.workspace-leaf.mod-active';

const sleep = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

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

			// ── Regression: after an inline edit ends, the base is scanned and watched again ──
			await page().waitFor(() => {
				const row = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .bases-tr'))
					.find(r => r.querySelector('.internal-link')?.textContent?.trim() === 'Task C');
				const el = row?.querySelector<HTMLElement>('.notional-select-cell');
				return !!el && !el.classList.contains('is-editing');
			});
			await openSheetOn('Task C');
			await page().tap(await sheetOptionPoint('Clear'));
			await page().waitFor(() => !app.metadataCache.getCache('Tasks/Task C.md')?.frontmatter?.status);
			await page().waitFor(() => !document.querySelector('.notional-select-bottom-sheet') && !document.querySelector('.notional-modal-backdrop'));
			await page().waitFor(() => {
				const row = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .bases-tr'))
					.find(r => r.querySelector('.internal-link')?.textContent?.trim() === 'Task C');
				const el = row?.querySelector<HTMLElement>('.notional-select-cell');
				return !!el && !el.classList.contains('has-chip');
			});
			expect(await page().evaluate(() => {
				const row = Array.from(document.querySelectorAll('.workspace-leaf.mod-active .bases-tr'))
					.find(r => r.querySelector('.internal-link')?.textContent?.trim() === 'Task C');
				return row?.querySelector<HTMLElement>('.notional-select-cell')?.classList.contains('has-chip') ?? false;
			})).toBe(false);
			await setStatus('Task C', 'Done');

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
