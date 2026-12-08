import { describe, expect, it } from 'vitest';
import type { Plugin } from 'obsidian';
import { DATA_VERSION } from '../../../src/core/constants';
import { DataStore } from '../../../src/core/DataStore';
import { ColorStore } from '../../../src/services/colors/ColorStore';
import { AUTO_COLOR_PREFIX } from '../../../src/services/colors/constants';
import { getAutoTagColor } from '../../../src/services/colors/getAutoTagColor';
import { resolveTagColor } from '../../../src/services/colors/resolveTagColor';

// A ColorStore over the given data.json content
async function storeWith(data: Record<string, unknown>): Promise<ColorStore> {
	const plugin = {
		loadData: async () => data,
		saveData: async () => undefined,
	} as unknown as Plugin;
	const store = new DataStore(plugin);
	await store.load();
	return new ColorStore(store);
}

describe('resolveTagColor', () => {
	it('keeps the color picked for the tag', () => {
		expect(resolveTagColor('Work', { work: 'blue' }, true)).toBe('blue');
	});

	it('generates a color for the other tags while auto is on', () => {
		expect(resolveTagColor('other', { work: 'blue' }, true))
			.toBe(AUTO_COLOR_PREFIX + getAutoTagColor('other'));
	});

	it('gives no color without a picked one while auto is off', () => {
		expect(resolveTagColor('other', { work: 'blue' }, false)).toBeNull();
	});
});

describe('ColorStore.tagColor', () => {
	it('puts the picked colors before the generated ones', async () => {
		const colors = await storeWith({
			version: DATA_VERSION,
			settings: { autoTagColors: true },
			selectColors: { work: 'blue' },
		});
		expect(colors.tagColor('Work')).toBe('blue');
		expect(colors.tagColor('other')).toBe(AUTO_COLOR_PREFIX + getAutoTagColor('other'));
	});

	it('generates nothing while auto tag colors is off', async () => {
		const colors = await storeWith({ version: DATA_VERSION });
		expect(colors.tagColor('other')).toBeNull();
	});

	it('re-emits a change when the setting flips', async () => {
		const colors = await storeWith({ version: DATA_VERSION });
		const seen: (string | null)[][] = [];
		colors.onChange((value, color) => seen.push([value, color]));
		colors.refresh();
		expect(seen).toEqual([[null, null]]);
	});
});
