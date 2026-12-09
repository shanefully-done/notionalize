# BoardFeature

**File**: `src/features/board/board.ts` (view: `BoardView.ts`)

## Purpose
Notion-like board view for Bases (`notional-board`): one column per value of a property, drag cards between columns (writes the value) and reorder them, drag columns, hide columns, color them.

## Implementation
- Registered through `registerFeatureBasesView` (`src/shared/entries/lifecycle/`), with a hover link source.
- `BoardView` gets its services as deps (colors, icons, select picker and its options), never another feature.
- Touch (`interactions/trackPointerDrag.ts`): a press arms a drag after `LONG_PRESS_MS` (500 ms, the shared constant of `src/shared/constants.ts`); the drag (ghost, `notional-board-dragging`) starts only once the finger moves more than `DRAG_THRESHOLD`. Releasing a held press that never moved calls `onLongPress`, which opens the card menu at the pointer (`BoardView.showCardMenu`); both a drag and a long press arm `swallowTouchTail` (`src/shared/touch/`) at the release, which swallows the touch's synthesized `contextmenu`/`mousedown`/`mouseup`/`click` until the next pointerdown (`TOUCH_TAIL_MAX_MS` caps the wait at 10 s) so the menu stays open and no note opens; a mouse drag only swallows the click that ends it. A `contextmenu` during the touch press is suppressed (the native long-press menu). Presses on a clickable icon or the note icon start no tracking; a finger press on a tag starts none either, the tag long press stays tag-colors', while a mouse press on a tag drags the card as before.
- The card menu (`shared/entries/showEntryMenu.ts`) gets `selectable` from the board: Select/Deselect toggles the note with `toggleSelected`, like Shift/Cmd-click, so a phone can build a selection without the (mouse-only) marquee.
- `renderSelectionBar` puts a `.notional-board-selection-bar` in the host (the board has no header control area of its own); `applySelection` adds `.has-selection` to it while the selection is non-empty. It holds a `trash-2` button labelled "Delete selected notes" that runs the same `confirmDelete` as Backspace. CSS shows the bar only under `@media (hover: none)`; desktop keeps the key.
- Phone column width: `layout/resolveColumnWidth.ts` caps the saved width to `window.innerWidth - PHONE_COLUMN_MARGIN` (40) when `Platform.isPhone`, else returns it (default 260 when unset). The `resize` listener re-applies the var on rotation. There is no column resize handle: the width is the `columnWidth` view option slider, left as is.
- `styles/board.scss`: `-webkit-user-select: none` and `-webkit-touch-callout: none` on the root, the cards and the column headers (an iOS callout cancels the drag), `overscroll-behavior-x: contain` on the board scroller: the board's horizontal scroll stops at its ends instead of chaining to the page, and no scroll-triggered back navigation runs. It does not own the drawer gesture: Obsidian starts the drawer from a touch at the window edge, above any view, so the board opens the drawer exactly where the native table does (the edge-swipe test compares the two).
- Tag columns (and tag values on cards, through the shared `renderBarProperties`) take `colors.tagColor`: a picked color first, else the one generated while auto tag colors is on. Select/status chips stay on `colors.get`.

## Limits
- Turning off relies on Bases internals of the base's controller (`view`, `viewContainerEl`, `update`, `clearError`, `getViewConfig`, `query`), see `src/shared/entries/lifecycle/types.ts`.
- A drag in progress when the feature is turned off is not cancelled (its ghost stays until the pointer is released).

## Turning off
Extends `Feature`. `deregisterView` only forgets the type: Obsidian keeps an open board running. So `onunload` closes every open board (its controller drops the view and runs `update()`): the base shows Obsidian's **"Base configured with an unknown view type: notional-board"** message, the view menu keeps the view name, and the `.base` file is left untouched. Turning it on again rebuilds those views (`clearError()` then `update()`), unless the base was closed or switched to another view meanwhile. The view removes its host class, `tabindex` and body drag class.
