/**
 * Search field of the pickers: no autocapitalization, autocorrection or
 * spellcheck, and a "done" return key. On iOS the autocapitalized first
 * letter also broke the filter.
 */
export function setSearchInputAttributes(input: HTMLInputElement): void {
	input.setAttribute('autocapitalize', 'off');
	input.setAttribute('autocorrect', 'off');
	input.setAttribute('spellcheck', 'false');
	input.setAttribute('enterkeyhint', 'done');
}
