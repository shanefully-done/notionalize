# Touch

**Files**: `src/shared/touch/`

## Purpose
What a touch synthesizes after a long press opened a menu or a drag ended, shared by the board, the timeline and tag-colors: the compatibility mouse events and click must not close that menu or activate what is under the finger.

## Modules
- `shouldSwallow.ts`: pure decision, `shouldSwallow(type, detail)`: the four events of the tail, but not a keyboard click (`detail === 0`).
- `swallowTouchTail.ts`: `swallowTouchTail(view)` listens on the view at capture for `contextmenu`, `mousedown`, `mouseup` and `click`; it ends on the next `pointerdown`, or after `TOUCH_TAIL_MAX_MS` (`src/shared/constants.ts`) when no press follows, and returns its disarm function. Call it when the menu opens (at the release), the drag ends, or a long press finds its element replaced by a re-render before the release (the click would land on the new element).
- `constants.ts`: `TOUCH_TAIL_EVENTS`, the events of the tail.

## Users
board (`interactions/trackPointerDrag.ts`), timeline (`attachBarDrag`, `attachLongPress`), tag-colors.
