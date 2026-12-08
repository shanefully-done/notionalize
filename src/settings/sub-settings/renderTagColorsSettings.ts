import { Setting } from 'obsidian';
import type { SettingsTabContext } from '../types';

// Auto tag colors: a color generated from the tag name, for the tags without a picked one
export function renderTagColorsSettings(containerEl: HTMLElement, ctx: SettingsTabContext): void {
	new Setting(containerEl)
		.setName('Auto tag colors')
		.setDesc('Colors each tag from its name, the same on every device. A color picked for a tag still wins.')
		.addToggle(toggle => toggle
			.setValue(ctx.settings.autoTagColors)
			.onChange(async value => {
				ctx.settings.autoTagColors = value;
				await ctx.save();
				// Tags are colored on render: restart the feature and re-render the views
				ctx.colors.refresh();
				ctx.features.restart('tag-colors');
			}));
}
