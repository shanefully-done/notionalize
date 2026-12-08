# Select picker service

**Files**: `src/services/select-picker/` (`SelectPicker.ts`, `dropdown/`, `bottom-sheet/`, `seeds/`)

## Purpose
The select value picker (dropdown on desktop, bottom sheet on phones), always loaded: select chips, board and timeline open it, so none of them depends on another feature.

## Behavior
- `show(anchor, fmKey, sourcePath, context)` opens it on an element; `dismiss()` / `dismissDropdown()` close it. Picking a value writes the frontmatter (`writeFrontmatterValue.ts`). `openPicker` / `getOptions` are what board and timeline use.
- Dismissal is the service's: `registerPickerDismissal.ts` closes the open picker on a press outside its panel (the sheet's backdrop included) or on Escape, for both kinds. The dropdown also closes when the document scrolls (not its own option list) or the visual viewport changes width (rotation, window resize). The keyboard it raises shrinks the height only: the dropdown stays while its search field is focused. Listeners are registered for the picker's lifetime and removed by `dismissDropdown` / `dismissModal`. The color palette swatches are outside the panel and keep it open.
- Dropdown listeners use `mousedown`, so `select-property`'s mousedown handler runs first and a click on the anchor cell toggles rather than reopens; the sheet uses `pointerdown`, since its touchstart handler cancels the synthesized mouse events.
- The dropdown focuses its search field only when `(hover: hover)` matches: on a tablet the field is tapped to search, which also avoids raising the keyboard over the options. Both search fields turn off autocapitalize, autocorrect and spellcheck, and ask for a "done" return key (`setSearchInputAttributes.ts`); the sheet's is 16px, and the dropdown's on a mobile layout, so iOS does not zoom the page.
- Bottom sheet: 60vh / 60dvh (`90vh` / `90dvh` expanded, the inline `maxHeight` follows the same fallback), a 40px drag handle with `touch-action: none` (the sheet too while dragging) that swipes down to dismiss. Its `touchmove` / `touchend` listeners live for the whole sheet, removed on dismiss.
- Owns the shared UI state (`ui`: open dropdown, bottom sheet, backdrop, anchor cell, timers, listeners).
- Seeds: `globalSeeds` merges the `select.options` of every `.base` (rebuilt when a base changes); `activeBaseSeeds` holds those of the active base. Options offered: the base's options (all the bases in the note properties panel), then `DEFAULT_OPTIONS` of the property (`constants.ts`: the common statuses for `status`), then the values already used (folder of the base, or vault).
- Tracks the active file alone: `onActiveFileChange((file, seedsRead) => …)` is called right away on a new active file, then with `seedsRead` once the seeds of an active base are read (again after it is modified). A read finishing after another file opened is dropped.
- Phone or not: `src/utils/isMobile.ts` (a phone in any orientation, or a touch screen narrower than 768px; tablets get the dropdown).
- Colors come from the colors service (`ColorStore`, `palette/`). On a mobile layout, option rows and color buttons/swatches get a 40px target (`styles/select-property.scss`).

## Users
select-property, board, timeline.
