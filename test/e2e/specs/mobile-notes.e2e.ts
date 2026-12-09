import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RUN_DIR } from '../harness/constants';
import {
	LANDSCAPE_PHONE_VIEWPORT, PHONE_VIEWPORT, TABLET_VIEWPORT,
	emulateDesktop, emulateMobile, setMobileViewport,
} from '../harness/mobile';
import { useObsidian } from '../harness/useObsidian';
import { activePath, exists, openBase, setColor, setFeature } from '../harness/workspace';

const OUT_DIR = path.join(RUN_DIR, 'mobile');
const BASE = 'Tasks/Tasks.base';

const sleep = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

describe('mobile emulation: folder notes, bases header, icons and tag colors', () => {
	const { page } = useObsidian();

	async function screenshot(name: string): Promise<void> {
		fs.mkdirSync(OUT_DIR, { recursive: true });
		await page().screenshot(path.join(OUT_DIR, name));
	}

	/** The side-peek feature is `desktopOnly`, so it still runs in the emulation (unlike on a real phone). */
	async function setSidePeek(on: boolean): Promise<void> {
		await page().evaluate(async (enabled: boolean) => {
			const { features } = app.plugins.plugins.notionalize;
			await (enabled ? features.enable('side-peek') : features.disable('side-peek'));
		}, on);
	}

	/**
	 * Mobile emulation around a test: the reloaded app is ready, side-peek is off,
	 * and the desktop UI with side-peek is restored in `finally`, even on failure.
	 * `phone: false` plus a viewport gives the wide touch (tablet) case.
	 */
	async function underMobile(run: () => Promise<void>, options: { phone?: boolean; viewport?: { width: number; height: number } } = {}): Promise<void> {
		try {
			await emulateMobile(page(), { phone: options.phone ?? true });
			if (options.viewport) await setMobileViewport(page(), options.viewport);
			await page().waitFor(() => {
				const { features } = app.plugins.plugins.notionalize;
				const enabled = features.definitions.filter((d: { id: string; desktopOnly: boolean }) => !d.desktopOnly && features.isEnabled(d.id));
				return app.workspace.layoutReady
					&& enabled.every((d: { id: string }) => features.isAvailable(d.id) && features.isRunning(d.id));
			});
			await setSidePeek(false);
			// The reload restores the mobile workspace: reduce it to one empty tab (like the desktop harness)
			await page().evaluate(async () => {
				type Leaf = { containerEl: HTMLElement; detach(): void; setViewState(state: unknown): Promise<void> };
				const leaves: Leaf[] = [];
				app.workspace.iterateRootLeaves((leaf: Leaf) => leaves.push(leaf));
				const first = leaves.find(leaf => !leaf.containerEl.closest('.notional-side-peek')) ?? leaves[0];
				leaves.filter(leaf => leaf !== first).forEach(leaf => leaf.detach());
				await first?.setViewState({ type: 'empty' });
				app.workspace.setActiveLeaf(first, { focus: true });
				// A previous test may have left the mobile explorer or backlinks drawer open
				app.workspace.leftSplit.collapse();
				app.workspace.rightSplit.collapse();
			});
			await run();
		} finally {
			await setSidePeek(true).catch(() => undefined);
			await emulateDesktop(page()).catch(() => undefined);
		}
	}

	/** Creates a folder unless it exists (the vault copy is shared by the spec files of a run). */
	async function ensureFolder(folder: string): Promise<void> {
		await page().evaluate(async (p: string) => {
			if (!app.vault.getAbstractFileByPath(p)) await app.vault.createFolder(p);
		}, folder);
	}

	async function ensureFile(filePath: string, content: string): Promise<void> {
		await page().evaluate(async (p: string, c: string) => {
			const parts = p.split('/');
			for (let i = 1; i < parts.length; i++) {
				const folder = parts.slice(0, i).join('/');
				if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
			}
			if (!app.vault.getAbstractFileByPath(p)) await app.vault.create(p, c);
		}, filePath, content);
	}

	/** Opens a note in reading mode on the active leaf (one view-state switch: no intermediate view). */
	async function openReading(filePath: string): Promise<void> {
		await page().evaluate(async (p: string) => {
			await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: p, mode: 'preview' }, active: true });
		}, filePath);
		await page().waitFor((p: string) => app.workspace.getActiveFile()?.path === p, filePath);
		await page().waitFor(() => !!document.querySelector(`.workspace-leaf.mod-active .markdown-reading-view`));
	}

	/** Opens a note in live preview (source mode) on the active leaf. */
	async function openSource(filePath: string): Promise<void> {
		await page().evaluate(async (p: string) => {
			await app.workspace.getLeaf(false).setViewState({ type: 'markdown', state: { file: p, mode: 'source' }, active: true });
		}, filePath);
		await page().waitFor((p: string) => app.workspace.getActiveFile()?.path === p, filePath);
		await page().waitFor(() => !!document.querySelector(`.workspace-leaf.mod-active .markdown-source-view`));
	}

	/** Opens a base on a view with its rows rendered. */
	async function openTable(filePath = BASE, view = 'Table'): Promise<void> {
		await openBase(page(), filePath, view);
		await page().waitFor(() => document.querySelectorAll(`.workspace-leaf.mod-active .bases-tr`).length > 0);
	}

	/** Whether a folder in the explorer is folded. */
	function isCollapsed(folderPath: string): Promise<boolean> {
		return page().evaluate((p: string) => !!document.querySelector(`.workspace-drawer .nav-folder-title[data-path="${p}"]`)?.closest('.nav-folder')?.classList.contains('is-collapsed'), folderPath);
	}

	/** The native view-header title of the active base leaf next to the injected one. */
	function baseTitleState() {
		return page().waitFor(() => {
			const leaf = document.querySelector('.workspace-leaf.mod-active');
			const content = leaf?.querySelector('.workspace-leaf-content');
			const nativeTitle = leaf?.querySelector<HTMLElement>('.view-header-title');
			const dbTitle = leaf?.querySelector<HTMLElement>('.notional-db-title');
			if (!leaf || content?.getAttribute('data-type') !== 'bases' || !nativeTitle || !dbTitle) return null;
			const buttons = Array.from(leaf.querySelectorAll<HTMLElement>('.view-header .clickable-icon'))
				.filter(el => { const rect = el.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; });
			return {
				nativeDisplay: getComputedStyle(nativeTitle).display,
				nativeText: nativeTitle.textContent,
				dbDisplay: getComputedStyle(dbTitle).display,
				dbWidth: dbTitle.getBoundingClientRect().width,
				visibleButtons: buttons.length,
			};
		});
	}

	/** Waits until a bottom sheet has finished sliding up (its bottom edge on the viewport bottom). */
	async function settleSheet(selector: string): Promise<void> {
		await page().waitFor((sel: string) => {
			const el = document.querySelector<HTMLElement>(sel);
			return !!el && Math.abs(el.getBoundingClientRect().bottom - innerHeight) < 1;
		}, selector);
		await sleep(60);
	}

	/** Center of an element once its rect has held still across three polls (layout settled). */
	function settledPoint(selector: string) {
		return page().waitFor((sel: string) => {
			const el = document.querySelector<HTMLElement>(sel);
			const rect = el?.getBoundingClientRect();
			if (!el || !rect?.width || !rect.height) return null;
			const sig = `${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)},${Math.round(rect.height)}`;
			const state = window as unknown as { __settled?: { sel?: string; sig?: string; count?: number } };
			if (state.__settled?.sel !== sel || state.__settled.sig !== sig) {
				state.__settled = { sel, sig, count: 1 };
				return null;
			}
			state.__settled.count = (state.__settled.count ?? 1) + 1;
			if (state.__settled.count < 3) return null;
			const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
			const hit = document.elementFromPoint(point.x, point.y);
			return hit && (hit === el || el.contains(hit)) ? point : null;
		}, selector);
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

	/** Center of a swatch of the open color palette. */
	function swatchPoint(color: string) {
		return page().waitFor((c: string) => {
			const el = document.querySelector<HTMLElement>(`.notional-color-palette-popup .notional-swatch--${c}`);
			if (!el || el.offsetParent === null) return null;
			const rect = el.getBoundingClientRect();
			return rect.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
		}, color);
	}

	/** Center of a reading-view tag, once its rect held still (the icon area shifts the text in). */
	function tagPoint(name: string) {
		return page().waitFor((n: string) => {
			const el = Array.from(document.querySelectorAll<HTMLElement>(`.workspace-leaf.mod-active .markdown-reading-view a.tag`))
				.find(tag => tag.textContent?.trim().replace(/^#/, '') === n);
			const rect = el?.getBoundingClientRect();
			if (!el || !rect?.width || !rect.height) return null;
			const sig = `${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)},${Math.round(rect.height)}`;
			const state = window as unknown as { __tagSettled?: { name?: string; sig?: string; count?: number } };
			if (state.__tagSettled?.name !== n || state.__tagSettled.sig !== sig) {
				state.__tagSettled = { name: n, sig, count: 1 };
				return null;
			}
			state.__tagSettled.count = (state.__tagSettled.count ?? 1) + 1;
			if (state.__tagSettled.count < 3) return null;
			const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
			return document.elementsFromPoint(point.x, point.y).some(e => e.classList.contains('tag')) ? point : null;
		}, name);
	}

	/** Attributes of the edited tag (its notion color). */
	function tagColor(name: string): Promise<string | null> {
		return page().evaluate((n: string) => {
			const el = Array.from(document.querySelectorAll<HTMLElement>(`.workspace-leaf.mod-active .markdown-reading-view a.tag`))
				.find(tag => tag.textContent?.trim().replace(/^#/, '') === n);
			return el?.getAttribute('data-notion-color') ?? null;
		}, name);
	}

	/** Flips auto tag colors in the live settings and restarts the feature that reads it on load. */
	async function setAutoTagColors(on: boolean): Promise<void> {
		await page().evaluate((enabled: boolean) => {
			const { features } = app.plugins.plugins.notionalize;
			// The feature manager keeps the shared context private; e2e reaches the live settings through it
			const manager = features as unknown as { context: { settings: { get(): { autoTagColors: boolean } } } };
			manager.context.settings.get().autoTagColors = enabled;
			features.restart('tag-colors');
		}, on);
	}

	// ── Folder notes ──────────────────────────────────────────────────────────

	it('folder without a folder note folds and unfolds on a tap, and its chevron still folds it', async () => {
		await underMobile(async () => {
			await ensureFolder('No Note');
			await page().evaluate(() => app.commands.executeCommandById('file-explorer:open'));

			const folderPoint = await page().waitFor(() => {
				const title = document.querySelector<HTMLElement>('.workspace-drawer .nav-folder-title[data-path="No Note"] .nav-folder-title-content');
				if (!title || title.offsetParent === null) return null;
				const rect = title.getBoundingClientRect();
				const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
				return rect.width && document.elementsFromPoint(point.x, point.y).some(e => e.closest('.nav-folder-title')) ? point : null;
			});
			const chevron = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-drawer .nav-folder-title[data-path="No Note"] .collapse-icon');
				const rect = el?.getBoundingClientRect();
				return rect?.width ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			// The persisted workspace may have left it folded: start unfolded
			if (await isCollapsed('No Note')) {
				await page().tap(chevron);
				await page().waitFor((p: string) => !document.querySelector(`.workspace-drawer .nav-folder-title[data-path="${p}"]`)?.closest('.nav-folder')?.classList.contains('is-collapsed'), 'No Note');
			}
			expect(await isCollapsed('No Note')).toBe(false);
			await screenshot('22-folder-toggle.png');

			await page().tap(folderPoint);
			await page().waitFor((p: string) => !!document.querySelector(`.workspace-drawer .nav-folder-title[data-path="${p}"]`)?.closest('.nav-folder')?.classList.contains('is-collapsed'), 'No Note');
			expect(await isCollapsed('No Note')).toBe(true);

			await page().tap(folderPoint);
			await page().waitFor((p: string) => !document.querySelector(`.workspace-drawer .nav-folder-title[data-path="${p}"]`)?.closest('.nav-folder')?.classList.contains('is-collapsed'), 'No Note');
			expect(await isCollapsed('No Note')).toBe(false);

			// The chevron still runs Obsidian's own fold, not the folder-note open
			await page().tap(chevron);
			await page().waitFor((p: string) => !!document.querySelector(`.workspace-drawer .nav-folder-title[data-path="${p}"]`)?.closest('.nav-folder')?.classList.contains('is-collapsed'), 'No Note');
			expect(await isCollapsed('No Note')).toBe(true);
		});
	}, 180_000);

	it('folder with a folder note opens the note on a tap of its name', async () => {
		await underMobile(async () => {
			await page().evaluate(() => app.commands.executeCommandById('file-explorer:open'));
			const tasksPoint = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.workspace-drawer .nav-folder-title[data-path="Tasks"] .nav-folder-title-content');
				if (!el || el.offsetParent === null) return null;
				const rect = el.getBoundingClientRect();
				const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
				return rect.width && document.elementsFromPoint(point.x, point.y).some(e => e.closest('.nav-folder-title')) ? point : null;
			});
			await screenshot('22-folder-open.png');
			await page().tap(tasksPoint);
			await page().waitFor(() => app.workspace.getActiveFile()?.path === 'Tasks/Tasks.base');
			expect(await activePath(page())).toBe('Tasks/Tasks.base');
		});
	}, 180_000);

	// ── Inline breadcrumb ─────────────────────────────────────────────────────

	it('inline breadcrumb renders above the title in reading and live preview, and a tap navigates', async () => {
		await underMobile(async () => {
			await ensureFile('Projects/Alpha/Note.md', '# Note\n');
			await openReading('Projects/Alpha/Note.md');

			const row = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-breadcrumb-row`);
				if (!el || el.dataset.notionalPath !== 'Projects/Alpha/Note.md') return null;
				// Laid out and tappable, not just inserted
				if (el.getBoundingClientRect().height <= 0) return null;
				return {
					segments: Array.from(el.querySelectorAll('.view-header-breadcrumb')).map(c => c.textContent?.trim()),
					headerDisplay: getComputedStyle(document.querySelector(`.workspace-leaf.mod-active .view-header-title-container`)!).display,
					next: el.nextElementSibling?.className ?? '',
					touchSize: el.getBoundingClientRect().height,
				};
			});
			expect(row.segments).toEqual(['Projects', 'Alpha']);
			expect(row.headerDisplay).toBe('none');
			expect(row.next).toMatch(/notional-icon-area|inline-title/);
			expect(row.touchSize).toBeGreaterThan(0);
			await screenshot('23-breadcrumb-inline.png');

			await page().tap(`.workspace-leaf.mod-active .notional-breadcrumb-row .view-header-breadcrumb`);
			await page().waitFor(() => app.workspace.getActiveFile()?.path === 'Projects/Projects.md');
			expect(await activePath(page())).toBe('Projects/Projects.md');

			// Live preview (source mode) renders the same row inside the note
			await openSource('Projects/Alpha/Note.md');
			await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-breadcrumb-row`);
				return el?.dataset.notionalPath === 'Projects/Alpha/Note.md';
			});
		});
	}, 180_000);

	it('folder note hides its duplicate breadcrumb segment, a root file has none, and the feature off leaves no row', async () => {
		await underMobile(async () => {
			await openReading('Projects/Alpha/Alpha.md');
			const duplicate = await page().waitFor(() => {
				const rowEl = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-breadcrumb-row`);
				if (rowEl?.dataset.notionalPath !== 'Projects/Alpha/Alpha.md') return null;
				if (rowEl.getBoundingClientRect().height <= 0) return null;
				const crumbs = Array.from(rowEl.querySelectorAll('.view-header-breadcrumb'));
				const last = crumbs[crumbs.length - 1];
				if (!last) return null;
				return { count: crumbs.length, duplicate: last.classList.contains('notional-breadcrumb-duplicate'), display: getComputedStyle(last).display };
			});
			expect(duplicate).toEqual({ count: 2, duplicate: true, display: 'none' });
			await screenshot('23-breadcrumb-duplicate.png');

			// A file at the vault root has no folder segments, so no row
			await openReading('Home.md');
			await sleep(300);
			expect(await page().evaluate(() => document.querySelectorAll(`.workspace-leaf.mod-active .notional-breadcrumb-row`).length)).toBe(0);

			// Feature off: no row anywhere, also not on a note that had one
			await openReading('Projects/Alpha/Note.md');
			await page().waitFor(() => !!document.querySelector(`.workspace-leaf.mod-active .notional-breadcrumb-row`));
			await setFeature(page(), 'breadcrumb-nav', false);
			await page().waitFor(() => document.querySelectorAll('.notional-breadcrumb-row').length === 0);
			expect(await page().evaluate(() => document.querySelectorAll('.notional-breadcrumb-row').length)).toBe(0);
			await setFeature(page(), 'breadcrumb-nav', true);
		});
	}, 180_000);

	// ── Database header ───────────────────────────────────────────────────────

	it('database header title is an editable phone-safe textbox', async () => {
		await underMobile(async () => {
			await openTable();
			const attributes = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-db-title`);
				if (!el) return null;
				return {
					autocapitalize: el.getAttribute('autocapitalize'),
					autocorrect: el.getAttribute('autocorrect'),
					autocomplete: el.getAttribute('autocomplete'),
					enterkeyhint: el.getAttribute('enterkeyhint'),
					role: el.getAttribute('role'),
					label: el.getAttribute('aria-label'),
					editable: el.isContentEditable,
					text: el.textContent,
				};
			});
			expect(attributes).toEqual({
				autocapitalize: 'off',
				autocorrect: 'off',
				autocomplete: 'off',
				enterkeyhint: 'done',
				role: 'textbox',
				label: 'Database name',
				editable: true,
				text: 'Tasks',
			});
			await screenshot('24-db-header.png');
		});
	}, 180_000);

	it('database header shows one name on a phone: the native base title is hidden, the bar keeps its buttons', async () => {
		await underMobile(async () => {
			await openTable();
			await page().waitFor(() => document.querySelectorAll('.workspace-leaf.mod-active .bases-tbody .bases-tr').length > 0);
			const state = await baseTitleState();
			expect(state.nativeDisplay).toBe('none');
			expect(state.nativeText).toBe('Tasks');
			expect(state.dbDisplay).not.toBe('none');
			expect(state.dbWidth).toBeGreaterThan(0);
			expect(state.visibleButtons).toBeGreaterThan(0);
			await screenshot('24-db-header-one-title.png');

			// Feature off: the injected title goes and Obsidian's native one shows again
			await setFeature(page(), 'database-header', false);
			await page().waitFor(() => !document.querySelector('.workspace-leaf.mod-active .notional-db-title'));
			const restored = await page().evaluate(() => {
				const title = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .view-header-title');
				return title ? { display: getComputedStyle(title).display, text: title.textContent } : null;
			});
			expect(restored?.text).toBe('Tasks');
			expect(restored?.display).not.toBe('none');
			await setFeature(page(), 'database-header', true);
		});
	}, 180_000);

	it('database header hides the native base title on a tablet too', async () => {
		await underMobile(async () => {
			await openTable();
			await page().waitFor(() => document.querySelectorAll('.workspace-leaf.mod-active .bases-tbody .bases-tr').length > 0);
			const state = await baseTitleState();
			expect(state.nativeDisplay).toBe('none');
			expect(state.nativeText).toBe('Tasks');
			expect(state.dbDisplay).not.toBe('none');
			expect(state.dbWidth).toBeGreaterThan(0);
		}, { phone: false, viewport: TABLET_VIEWPORT });
	}, 180_000);

	// Probe for the orchestrator (a review flagged the removed `top: $db-header-height-mobile` rule):
	// where Obsidian's own toolbar lands on a scrolled phone and whether the injected header covers it.
	it('database header: a scrolled base reports the toolbar position and overlap', async () => {
		await underMobile(async () => {
			await ensureFile('MobileScroll/Scroll.base', 'filters:\n  and:\n    - file.inFolder("MobileScroll")\nviews:\n  - type: table\n    name: Table\n');
			for (let i = 0; i < 30; i++) {
				await ensureFile(`MobileScroll/Row ${String(i).padStart(2, '0')}.md`, `---\nvalue: row ${i}\n---\n`);
			}
			await openTable('MobileScroll/Scroll.base');
			await page().waitFor(() => document.querySelectorAll('.workspace-leaf.mod-active .bases-tbody .bases-tr').length > 0);
			// The table scrolls inside Bases' own `.bases-view`, not the view content
			const scrolled = await page().evaluate(() => {
				const view = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .bases-view')!;
				view.scrollTop = Math.min(500, view.scrollHeight - view.clientHeight);
				return { scrollTop: view.scrollTop, scrollHeight: view.scrollHeight, clientHeight: view.clientHeight };
			});
			await page().waitFor(() => (document.querySelector<HTMLElement>('.workspace-leaf.mod-active .bases-view')?.scrollTop ?? 0) > 0);
			await sleep(300);
			const probe = await page().evaluate(() => {
				const toolbar = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .bases-header');
				const header = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .notional-db-header');
				const style = toolbar ? getComputedStyle(toolbar) : null;
				const toolbarRect = toolbar?.getBoundingClientRect();
				const headerRect = header?.getBoundingClientRect();
				return {
					toolbarPosition: style?.position ?? null,
					toolbarTop: style?.top ?? null,
					toolbarRect: toolbarRect ? { top: toolbarRect.top, bottom: toolbarRect.bottom, height: toolbarRect.height } : null,
					headerRect: headerRect ? { top: headerRect.top, bottom: headerRect.bottom, height: headerRect.height } : null,
					covered: !!toolbarRect && !!headerRect && toolbarRect.top < headerRect.bottom,
				};
			});
			console.log('BASES_HEADER_SCROLLED', JSON.stringify({ ...scrolled, ...probe }));
			await screenshot('24-bases-header-scrolled.png');
			expect(scrolled.scrollTop).toBeGreaterThan(0);
			expect(probe.headerRect?.height).toBeGreaterThan(0);
		});
	}, 180_000);

	it('database header renames the base and its folder on focus, type and blur', async () => {
		await underMobile(async () => {
			await ensureFile('Renames/Renames.base', 'views:\n  - type: table\n    name: Table\n');
			await openTable('Renames/Renames.base');

			const titlePoint = await settledPoint(`.workspace-leaf.mod-active .notional-db-title`);
			await page().tap(titlePoint);
			await page().waitFor(() => document.activeElement?.classList.contains('notional-db-title'));
			expect(await page().evaluate(() => document.activeElement?.classList.contains('notional-db-title'))).toBe(true);

			await page().evaluate(() => {
				const el = document.querySelector(`.workspace-leaf.mod-active .notional-db-title`)!;
				const range = document.createRange();
				range.selectNodeContents(el);
				const selection = getSelection()!;
				selection.removeAllRanges();
				selection.addRange(range);
			});
			await page().type('Side projects');
			await screenshot('24-db-rename.png');

			// No keyboard on the emulation: a tap elsewhere is the blur that commits
			await page().tap(`.workspace-leaf.mod-active .bases-header`);
			await page().waitFor(() => !!app.vault.getAbstractFileByPath('Side projects/Side projects.base'));
			expect(await exists(page(), 'Side projects/Side projects.base')).toBe(true);
			expect(await exists(page(), 'Renames/Renames.base')).toBe(false);
			expect(await page().evaluate(() => document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-db-title`)?.textContent)).toBe('Side projects');
		});
	}, 180_000);

	it('database header keeps the compact sticky header in landscape', async () => {
		await underMobile(async () => {
			await setMobileViewport(page(), LANDSCAPE_PHONE_VIEWPORT);
			await openTable();
			const header = await page().evaluate(() => {
				const el = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-db-header`)!;
				const title = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-db-title`)!;
				const style = getComputedStyle(el);
				return { position: style.position, paddingTop: style.paddingTop, titleSize: getComputedStyle(title).fontSize };
			});
			expect(header).toEqual({ position: 'sticky', paddingTop: '8px', titleSize: '20px' });
			await screenshot('24-db-header-landscape.png');
			await setMobileViewport(page(), PHONE_VIEWPORT);
		});
	}, 180_000);

	// ── Icons ─────────────────────────────────────────────────────────────────

	it('icon add button is visible without hover on a note and on a base', async () => {
		await underMobile(async () => {
			await openReading('Home.md');
			const noteButton = await page().waitFor(() => {
				const button = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-icon-area .notional-add-icon-btn--touch-device`);
				if (!button) return null;
				const style = getComputedStyle(button);
				const rect = button.getBoundingClientRect();
				if (rect.width <= 0 || rect.height <= 0 || style.display === 'none' || style.visibility === 'hidden') return null;
				const title = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .inline-title`);
				return {
					opacity: style.opacity,
					pointerEvents: style.pointerEvents,
					aboveTitle: !!title && rect.bottom <= title.getBoundingClientRect().top,
					height: rect.height,
				};
			});
			expect(noteButton).toMatchObject({ opacity: '0.5', pointerEvents: 'auto', aboveTitle: true });
			expect(noteButton.height).toBeGreaterThan(0);

			await openTable();
			const baseButton = await page().waitFor(() => {
				const button = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-db-header .notional-add-icon-btn--touch-device`);
				if (!button || button.offsetParent === null) return null;
				const style = getComputedStyle(button);
				return { opacity: style.opacity, pointerEvents: style.pointerEvents, height: button.getBoundingClientRect().height };
			});
			expect(baseButton).toMatchObject({ opacity: '0.5', pointerEvents: 'auto' });
			expect(baseButton.height).toBeGreaterThan(0);
			await screenshot('25-icons-add-button.png');
		});
	}, 180_000);

	it('icon picker opens as a mobile sheet with touch metrics and drag-closes', async () => {
		await underMobile(async () => {
			await openReading('Home.md');
			const button = await settledPoint(`.workspace-leaf.mod-active .notional-icon-area .notional-add-icon-btn--touch-device`);
			await page().tap(button);
			await page().waitFor(() => !!document.querySelector('.notional-icon-picker.is-mobile.is-visible'));
			await settleSheet('.notional-icon-picker');

			const metrics = await page().evaluate(() => {
				const picker = document.querySelector<HTMLElement>('.notional-icon-picker')!;
				const handle = picker.querySelector<HTMLElement>('.notional-picker-drag-handle');
				const tab = picker.querySelector<HTMLElement>('.notional-picker-tab');
				const option = picker.querySelector<HTMLElement>('.notional-icon-option');
				const search = picker.querySelector<HTMLElement>('.notional-picker-search');
				const optionRect = option?.getBoundingClientRect();
				return {
					sheetHeight: picker.getBoundingClientRect().height,
					handleHeight: handle?.getBoundingClientRect().height ?? 0,
					tabHeight: tab?.getBoundingClientRect().height ?? 0,
					option: optionRect ? { width: optionRect.width, height: optionRect.height } : null,
					searchFontSize: search ? getComputedStyle(search).fontSize : '',
				};
			});
			expect(metrics.sheetHeight).toBeGreaterThan(0);
			expect(metrics.handleHeight).toBeGreaterThanOrEqual(40);
			expect(metrics.tabHeight).toBeGreaterThanOrEqual(40);
			expect(metrics.option?.width).toBeGreaterThanOrEqual(44);
			expect(metrics.option?.height).toBeGreaterThanOrEqual(44);
			expect(metrics.searchFontSize).toBe('16px');
			await screenshot('25-icons-picker.png');

			// Emoji tab: 44px options too
			await page().tap('.notional-icon-picker .notional-picker-tab[data-tab="emoji"]');
			const emoji = await page().waitFor(() => {
				const rect = document.querySelector('.notional-icon-picker .notional-emoji-option')?.getBoundingClientRect();
				return rect ? { width: rect.width, height: rect.height } : null;
			});
			expect(emoji.width).toBeGreaterThanOrEqual(44);
			expect(emoji.height).toBeGreaterThanOrEqual(44);

			// The drag handle closes the sheet when dragged down far enough
			const handle = await page().waitFor(() => {
				const rect = document.querySelector('.notional-icon-picker .notional-picker-drag-handle')?.getBoundingClientRect();
				return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
			});
			const sheetHeight = await page().evaluate(() => document.querySelector<HTMLElement>('.notional-icon-picker')?.getBoundingClientRect().height ?? 0);
			await page().swipe(handle, { x: handle.x, y: handle.y + sheetHeight * 0.5 }, { steps: 6 });
			await page().waitFor(() => !document.querySelector('.notional-icon-picker'));
			expect(await page().evaluate(() => !!document.querySelector('.notional-icon-picker'))).toBe(false);
		});
	}, 180_000);

	it('icon picker opens from a base header, and a note embedding a base keeps its icon', async () => {
		await underMobile(async () => {
			await openTable();
			const baseButton = await settledPoint(`.workspace-leaf.mod-active .notional-db-header .notional-add-icon-btn--touch-device`);
			await page().tap(baseButton);
			await page().waitFor(() => !!document.querySelector('.notional-icon-picker.is-mobile.is-visible'));
			await settleSheet('.notional-icon-picker');
			await page().tap({ x: 10, y: 10 });
			await page().waitFor(() => !document.querySelector('.notional-icon-picker'));

			// A note that embeds a base keeps its page icon area on mobile
			await ensureFile('Mobile/Embed.md', '![[Tasks.base]]\n');
			await page().evaluate(async () => {
				const { features } = app.plugins.plugins.notionalize;
				// The icon store lives on the private feature context, next to the public feature manager
				const manager = features as unknown as { context: { services: { icons: { set(p: string, c: { icon: string; color: string }): Promise<void> } } } };
				await manager.context.services.icons.set('Mobile/Embed.md', { icon: 'star', color: 'default' });
			});
			await openReading('Mobile/Embed.md');
			const embedIcon = await page().waitFor(() => {
				const area = document.querySelector<HTMLElement>(`.workspace-leaf.mod-active .notional-icon-area.has-icon`);
				const embed = document.querySelector(`.workspace-leaf.mod-active .internal-embed`);
				const title = document.querySelector(`.workspace-leaf.mod-active .inline-title`);
				if (!area || !embed || !title) return null;
				return { height: area.getBoundingClientRect().height };
			});
			expect(embedIcon.height).toBeGreaterThan(0);
			await screenshot('25-icons-embed.png');

			// The icon opens the same sheet, with its 40px Remove button
			const iconPoint = await settledPoint(`.workspace-leaf.mod-active .notional-icon-area.has-icon .notional-icon-header`);
			await page().tap(iconPoint);
			await page().waitFor(() => !!document.querySelector('.notional-icon-picker.is-mobile.is-visible'));
			await settleSheet('.notional-icon-picker');
			const removeHeight = await page().waitFor(() => {
				const el = document.querySelector<HTMLElement>('.notional-icon-picker .notional-picker-remove-btn');
				return el ? el.getBoundingClientRect().height : null;
			});
			expect(removeHeight).toBeGreaterThanOrEqual(40);
			await page().tap({ x: 10, y: 10 });
			await page().waitFor(() => !document.querySelector('.notional-icon-picker'));
		});
	}, 180_000);

	// ── Tag colors ────────────────────────────────────────────────────────────

	it('tag color: a short tap or a swipe starting on the tag opens no menu', async () => {
		await underMobile(async () => {
			await setColor(page(), 'project', 'blue');
			await openReading('Home.md');
			const point = await tagPoint('project');

			await page().tap(point);
			await sleep(400);
			expect(await page().evaluate(() => document.querySelectorAll('.menu').length)).toBe(0);

			// The tap may open the tag search: reopen the note for the swipe
			await openReading('Home.md');
			const nextPoint = await tagPoint('project');
			await page().swipe(nextPoint, { x: nextPoint.x + 60, y: nextPoint.y });
			await sleep(300);
			expect(await page().evaluate(() => document.querySelectorAll('.menu').length)).toBe(0);
			await setColor(page(), 'project', null);
		});
	}, 180_000);

	it('tag color: a long press opens exactly one Change color menu and it stays open after the release', async () => {
		await underMobile(async () => {
			await setColor(page(), 'project', 'blue');
			await openReading('Home.md');
			const point = await tagPoint('project');
			expect(await tagColor('project')).toBe('blue');

			await page().longPress(point, 800);
			await page().waitFor(() => !!document.querySelector('.menu'));
			// The release's synthesized events must not close it
			await sleep(600);
			const menu = await page().evaluate(() => ({
				menus: document.querySelectorAll('.menu').length,
				text: document.querySelector('.menu')?.textContent ?? '',
			}));
			expect(menu.menus).toBe(1);
			expect(menu.text).toContain('Change color');
			await screenshot('26-tag-menu.png');

			await page().tap(await menuItemPoint('Change color'));
			await page().waitFor(() => !!document.querySelector('.notional-color-palette-popup'));
			await page().press('Escape');
			await page().waitFor(() => !document.querySelector('.notional-color-palette-popup'));
			await setColor(page(), 'project', null);
		});
	}, 180_000);

	it('tag color: the menu picks a color, and a picked color wins over the generated one', async () => {
		await underMobile(async () => {
			await ensureFile('Mobile/Tags.md', '#project #alpha\n');
			await setColor(page(), 'project', 'blue');
			await setAutoTagColors(true);
			await openReading('Mobile/Tags.md');
			await tagColorStartsWith('project', 'blue');
			await tagColorStartsWith('alpha', 'auto-');
			const generated = await tagColor('alpha');
			expect(generated?.startsWith('auto-')).toBe(true);
			expect(await tagColor('project')).toBe('blue');

			// Pick a color on the menu: it wins over the generated one
			const point = await tagPoint('project');
			await page().longPress(point, 800);
			await page().tap(await menuItemPoint('Change color'));
			await page().waitFor(() => !!document.querySelector('.notional-color-palette-popup'));
			await page().tap(await swatchPoint('green'));
			await tagColorStartsWith('project', 'green');
			expect(await tagColor('project')).toBe('green');
			expect(await tagColor('alpha')).toBe(generated);
			await screenshot('26-tag-picked.png');

			// Turning auto off keeps the picked color on the tag and drops the generated one
			await setAutoTagColors(false);
			await waitTagColor('alpha', null);
			expect(await tagColor('project')).toBe('green');
			expect(await tagColor('alpha')).toBe(null);
			await setColor(page(), 'project', null);
		});
	}, 180_000);

	/** `waitFor` predicate for a tag whose notion color starts with `prefix`. */
	function tagColorStartsWith(name: string, prefix: string): Promise<boolean> {
		return page().waitFor((n: string, p: string) => {
			const el = Array.from(document.querySelectorAll<HTMLElement>(`.workspace-leaf.mod-active .markdown-reading-view a.tag`))
				.find(tag => tag.textContent?.trim().replace(/^#/, '') === n);
			return !!el?.getAttribute('data-notion-color')?.startsWith(p);
		}, name, prefix);
	}

	/** Waits for a tag's notion color to be exactly `expected` (null: no color). */
	function waitTagColor(name: string, expected: string | null): Promise<boolean> {
		return page().waitFor((n: string, e: string | null) => {
			const el = Array.from(document.querySelectorAll<HTMLElement>(`.workspace-leaf.mod-active .markdown-reading-view a.tag`))
				.find(tag => tag.textContent?.trim().replace(/^#/, '') === n);
			return !!el && (el.getAttribute('data-notion-color') ?? null) === e;
		}, name, expected);
	}
});
