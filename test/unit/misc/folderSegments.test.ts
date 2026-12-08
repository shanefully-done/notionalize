import { describe, expect, it } from 'vitest';
import { folderSegments } from '../../../src/features/breadcrumb-nav/folderSegments';

describe('folderSegments', () => {
	it('lists the folders of a nested file from the vault root', () => {
		expect(folderSegments('Projects/Website redesign/Page.md')).toEqual(['Projects', 'Website redesign']);
	});

	it('lists the parent of a folder note, without the title segment', () => {
		expect(folderSegments('Projects/Website redesign/Website redesign.md')).toEqual(['Projects', 'Website redesign']);
	});

	it('has no segment for a file at the vault root', () => {
		expect(folderSegments('Note.md')).toEqual([]);
	});
});
