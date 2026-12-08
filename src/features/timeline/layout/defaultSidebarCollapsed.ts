/** List column collapse state: the choice saved in the view, or collapsed by default on a phone. */
export function defaultSidebarCollapsed(stored: unknown, phone: boolean): boolean {
	if (typeof stored === 'boolean') return stored;
	return phone;
}
