# TagColorsFeature

**Files**: `src/features/tag-colors/tag-colors.ts`, `styles/tag-colors.scss`

## Purpose
Gives tags a Notion color, from the map shared with the select chips and board columns (`services/colors/ColorStore`, keys lowercased, tags without `#`).

## Behavior
- Right-click (long press on mobile) on a tag → **Change color** opens the shared palette on it
- Command **Set tag color** → fuzzy list of the vault tags, then the palette anchored where the modal was (`notional-tag-palette-anchor`, removed on close)

## Implementation
- Every window, main and popouts: the ones open at load (`iterateAllLeaves`), then `window-open`; `window-close` drops a window's state. Per window (`attach`):
  - tag links (`a.tag`) and tag property pills get `data-notion-color` (`decorateTags.ts`): once, then on each batch of added nodes (`MutationObserver` on its `body`), and again on every color change
  - editor hashtags are re-rendered too often to decorate: one rule per colored tag (`buildTagStylesheet.ts`) goes in a per-window stylesheet (`adoptTagStylesheet.ts`): a constructed stylesheet in `adoptedStyleSheets` where the document supports it (WebKit 16.4+), else a `<style>` element in the window's head (older WebKit throws on `new CSSStyleSheet()` and has no `adoptedStyleSheets`). The returned `update(css)` / `remove()` hides both paths
  - a capture `contextmenu` listener for the mouse, and a touch long press: 500 ms (`LONG_PRESS_MS`) with the finger within `DRAG_THRESHOLD`, cancelled by the move, a `pointerup` or a `pointercancel`. It opens the same menu at the pointer with `Menu.showAtPosition`. When the long press opened the menu, the `contextmenu` and compatibility `mousedown` / `mouseup` / `click` the same touch synthesizes are swallowed by `swallowTouchTail` (`src/shared/touch/`) from the release on, until a new `pointerdown` (`TOUCH_TAIL_MAX_MS` caps the wait at 10 s) so they cannot open a second menu or close the open one; a touch `contextmenu` that arrives first stands in for the timer, and the skip of that contextmenu resets on every `pointerdown`
- Node checks use `instanceOf()`, not `instanceof`: popout nodes come from another window's classes
- The palette opens in its anchor's window (`openColorPalette` uses `anchor.doc`)
- Extends `Feature`: `onunload` cancels a pending long press, detaches every window (observer, stylesheet, `data-notion-color`), so tags get their native look back, and removes the palette anchor
