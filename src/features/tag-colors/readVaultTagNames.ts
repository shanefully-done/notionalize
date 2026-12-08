import type { App } from 'obsidian';

/** Names of the vault's tags, without '#'. */
export function readVaultTagNames(app: App): string[] {
	// getTags() is not in the public typings: "#tag" → count
	const cache = app.metadataCache as unknown as { getTags: () => Record<string, number> };
	return Object.keys(cache.getTags()).map(tag => tag.replace(/^#/, ''));
}
