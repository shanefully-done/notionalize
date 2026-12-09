# TimelineFeature

**File**: `src/features/timeline/timeline.ts` (view: `TimelineView.ts`)

## Purpose
Notion-like timeline view for Bases (`notional-timeline`): one bar per dated note, drag to move, resize the ends, reorder rows, zoom levels, resizable sidebar.

## Implementation
- Registered through `registerFeatureBasesView` (`src/shared/entries/lifecycle/`), with a hover link source.
- `TimelineView` gets its services as deps (colors, icons, select picker), never another feature. It re-renders on `colors.onChange` (a color picked, a setting that changes how tags resolve). Tag values on bars take `colors.tagColor`; select/status chips stay on `colors.get`.

## Limits
- Turning off relies on Bases internals of the base's controller (`view`, `viewContainerEl`, `update`, `clearError`, `getViewConfig`, `query`), see `src/shared/entries/lifecycle/types.ts`.
- A drag in progress when the feature is turned off is not cancelled.
- Writing a time converts the start and end properties from "Date" (or untyped) to "Date & time" through the internal `app.metadataTypeManager` (`getPropertyInfo`, `setType`, `write/getTypeManager.ts`), vault-wide (`write/ensureDatetimeTypes.ts`). A "Date & time" property shows a date-only value at 00:00 and drops the "Open daily note" link.

## Start and end properties
- A view without `startProperty` gets the guessed pair written to its config on render (`options/guessDateProperties.ts`): base note properties first, then the vault's "Date"/"Date & time" properties from the internal `metadataTypeManager.getAllProperties()` (`allProperties` only lists the base's notes). Only once: a set start means the user chose.
- A note with only an end value sits on that day; a write adds its start.

## Hour zoom
- `isHourScale(dayWidth)` decides it. A timed note (`EntryRow.timed`: start or end has a time) sits at its times and moves by 15 minutes; a date-only note keeps whole days and moves by days.
- Any bar resizes by 15 minutes and is written with times (`withTime`); a date-only bar's end edge is the next midnight.

## Turning off
Extends `Feature`. `deregisterView` only forgets the type: Obsidian keeps an open timeline running. So `onunload` closes every open timeline (its controller drops the view and runs `update()`): the base shows Obsidian's **"Base configured with an unknown view type: notional-timeline"** message, the view menu keeps the view name, and the `.base` file is left untouched. Turning it on again rebuilds those views (`clearError()` then `update()`), unless the base was closed or switched to another view meanwhile. The view removes its host class, `tabindex` and body drag state.

## Touch
Touch facts: no hover, no reliable `contextmenu` (never on iOS), a tap synthesizes mouse events and a click, and a finger drag does not synthesize `mousemove`. Rules for a control that only showed on hover also apply under `@media (hover: none)`.

- **Menus**: `contextmenu` stays for the mouse (bars: `attachBarDrag`, list titles: `attachLongPress`). On touch, `LONG_PRESS_MS` (500 ms) arms a press; a bar opens the entry menu when released without moving past `DRAG_THRESHOLD`, and a list title opens it on release. Android's `contextmenu` during a long press opens the menu once; `swallowTouchTail` (`src/shared/touch/`) then swallows the rest of that touch's synthesized events (`contextmenu`, `mousedown`/`mouseup`, `click`) at window capture from the release until the next pointerdown (`TOUCH_TAIL_MAX_MS` caps the wait at 10 s), so the menu stays open and the note doesn't also open; a keyboard click (`detail === 0`) passes. When a render replaces the pressed title before `LONG_PRESS_MS` (a data update or a layout change), the timer has no element left to open a menu for: it still arms `swallowTouchTail` before dropping the press, so the release's click cannot open the title that took its place. New controls react to `click` (never `touchstart`), so a tap works; only the click synthesized after a menu-opening long press is swallowed.
- **Selection**: the marquee stays mouse-only; touch selects through the entry menu's `selectable` (Select/Deselect, same toggle as Shift-click). While a selection exists the toolbar shows a `trash-2` **Delete selected notes** button (`notional-timeline-toolbar-delete`) under `(hover: none)`, calling the same `requestDelete()` as Delete/Backspace. `applySelection` hides the `⌫ to delete` shortcut under `(hover: none)` and keeps the count.
- **Drag and reorder**: a bar drag arms silently at `LONG_PRESS_MS` (no ghost, tooltip or body cursor) and only shows its preview after the finger moves past `DRAG_THRESHOLD`. After the long press a mostly vertical move asks `reorder()` exactly like the mouse path (`reorderAsked` guards one ask per press); a horizontal move starts the flat drag. A bar narrower than the two resize hit areas (`2 × TOUCH_RESIZE_HIT_WIDTH`) is moved, never resized, because at the **All** zoom the handles cover it.
- **Resize handles**: `renderBar` emits 9 px handles; under `(hover: none)` the stylesheet makes the grip always visible and adds a transparent `::before` hit area of 24 px (16 outside, 8 inside each bar edge).
- **New note placement**: `attachRowPlacement` is two-step on touch. The first tap on an empty track shows the ghost at the snapped step (`is-visible`), a tap inside the shown ghost creates the note at the ghost's left edge (the step it shows, not under the finger), a tap elsewhere in the track moves the ghost, and `Escape`, a re-render or a `pointerdown` outside that track hides it (the view listens on its `ownerDocument`). The mouse path is unchanged and the ghost never follows a finger.
- **Phone layout**: `isCompact` (container < `MOBILE_WIDTH`) plus `Platform.isPhone` (or Obsidian's `is-phone` body class, which also covers mobile emulation) marks `phoneCompact`; `defaultSidebarCollapsed` then collapses the list when the view has no saved collapse state (a saved choice wins). The toolbar's **Show list** and the header's `«` toggle write `sidebarCollapsed` as before.
- **Older WebViews**: the palette and the selected-row tint define plain `rgba(…)` values first and override them with `color-mix()` inside `@supports`, so grid lines, weekend shading and bar fills survive iOS < 16.2 / Chrome < 111.
