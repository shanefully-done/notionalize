import { describe, expect, it } from 'vitest';
import { decideFolderClick } from '../../../src/features/folder-view/decideFolderClick';

describe('decideFolderClick', () => {
	it('leaves a chevron click to Obsidian, even with a folder note on mobile', () => {
		expect(decideFolderClick(true, true, true)).toEqual({
			openNote: false,
			stopPropagation: false,
			collapseDrawers: false,
		});
	});

	it('leaves a folder without a folder note to the native toggle', () => {
		expect(decideFolderClick(false, false, false)).toEqual({
			openNote: false,
			stopPropagation: false,
			collapseDrawers: false,
		});
	});

	it('opens the folder note on desktop without closing a drawer', () => {
		expect(decideFolderClick(false, true, false)).toEqual({
			openNote: true,
			stopPropagation: true,
			collapseDrawers: false,
		});
	});

	it('opens the folder note and closes the drawers in the mobile app', () => {
		expect(decideFolderClick(false, true, true)).toEqual({
			openNote: true,
			stopPropagation: true,
			collapseDrawers: true,
		});
	});
});
