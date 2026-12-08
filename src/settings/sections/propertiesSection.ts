import { renderTagColorsSettings } from '../sub-settings/renderTagColorsSettings';
import type { SettingsSection } from '../types';

export const propertiesSection: SettingsSection = {
	name: 'Properties',
	subSettings: {
		'tag-colors': renderTagColorsSettings,
	},
};
