/** HEIC decoding shells out to macOS's sips: the desktop app on macOS only. */
export function canConvertHeic(isDesktopApp: boolean, isMacOS: boolean): boolean {
	return isDesktopApp && isMacOS;
}
