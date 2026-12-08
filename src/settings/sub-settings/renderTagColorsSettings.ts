import { Setting } from 'obsidian';
import type { SettingsTabContext } from '../types';

// Auto tag colors: a color generated from the tag name, stored per-tag colors ignored
export function renderTagColorsSettings(containerEl: HTMLElement, ctx: SettingsTabContext): void {
	new Setting(containerEl)
		.setName('Auto tag colors')
		.setDesc('Colors each tag from its name, the same on every device. Colors picked per tag are ignored.')
		.addToggle(toggle => toggle
			.setValue(ctx.settings.autoTagColors)
			.onChange(async value => {
				ctx.settings.autoTagColors = value;
				await ctx.save();
				// Tags are colored on render: restart the feature
				ctx.features.restart('tag-colors');
			}));
}
