// Folders of a file path, from the vault root, one per breadcrumb segment.
// A file at the vault root has none.
export function folderSegments(filePath: string): string[] {
	const parts = filePath.split('/');
	parts.pop();
	return parts.filter((name) => name !== '');
}
