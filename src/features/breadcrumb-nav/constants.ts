// Obsidian class names this feature queries (no dot — use `.${CLASSES.x}` for selectors)
export const CLASSES = {
	breadcrumb: 'view-header-breadcrumb',
	breadcrumbParent: 'view-header-title-parent',
	breadcrumbSeparator: 'view-header-breadcrumb-separator',
	titleContainer: 'view-header-title-container',
	viewHeader: 'view-header',
	inlineTitle: 'inline-title',
	// IconsFeature's area above the inline title: the row goes before it
	iconArea: 'notional-icon-area',
	// Own
	duplicate: 'notional-breadcrumb-duplicate',
	inlineRow: 'notional-breadcrumb-row',
} as const;

// Nodes whose change requires the inline row to be rendered again
export const INLINE_TRIGGER_SELECTOR = `.${CLASSES.inlineTitle}, .${CLASSES.iconArea}, .${CLASSES.inlineRow}, .${CLASSES.viewHeader}`;
