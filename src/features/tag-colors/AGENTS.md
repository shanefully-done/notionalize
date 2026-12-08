# TagColorsFeature

**Files**: `src/features/tag-colors/tag-colors.ts`, `styles/tag-colors.scss`

## Purpose
Gives tags a Notion color: the map shared with the select chips and board columns (`services/colors/ColorStore`, keys lowercased, tags without `#`), or, with the **Auto tag colors** sub-setting on, a color generated from the tag name.

## Behavior
- Right-click (long press on mobile) on a tag → **Change color** opens the shared palette on it
- Command **Set tag color** → fuzzy list of the vault tags, then the palette anchored where the modal was (`notional-tag-palette-anchor`, removed on close)
- **Auto tag colors** (Settings → Notionalize → Properties, under Tag colors, off by default): `getAutoTagColor` hashes the tag key (lowercased, without `#`, FNV-1a) and cycles through the 9 generated names (`gray`, `brown`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, `red`), so a tag gets the same color on every device and across restarts
  - Its `data-notion-color` is `auto-<name>`: opaque text and background from `--notional-auto-tag-<name>-{text,bg}` (`styles/_notion-colors.scss`), never the palette's `--notional-<name>-*` look
  - A per-tag color has no effect while it is on, so the feature offers neither the palette nor the command then (the palette itself is shared, the select chips keep it)
  - The setting restarts the feature (`features.restart('tag-colors')`); the colors are read on render (`resolveTagColor`), so no reload is needed

## Implementation
- Every window, main and popouts: the ones open at load (`iterateAllLeaves`), then `window-open`; `window-close` drops a window's state. Per window (`attach`):
  - tag links (`a.tag`) and tag property pills get `data-notion-color` (`decorateTags.ts`, through `resolveTagColor.ts`): once, then on each batch of added nodes (`MutationObserver` on its `body`), and again on every color change
  - editor hashtags are re-rendered too often to decorate: a constructed stylesheet in its `adoptedStyleSheets` (no `<style>`) holds one rule per colored tag (`buildTagStylesheet.ts`). Built by that window's `CSSStyleSheet`: a stylesheet can't be adopted by another document
  - with auto on, the editor rules cover every vault tag (`readVaultTagNames.ts`) and are rebuilt on `metadataCache.changed`, so a tag created meanwhile is colored too
  - a capture `contextmenu` listener, not registered while auto is on
- Node checks use `instanceOf()`, not `instanceof`: popout nodes come from another window's classes
- The palette opens in its anchor's window (`openColorPalette` uses `anchor.doc`)
- Extends `Feature`: `onunload` detaches every window (observer, stylesheet, `data-notion-color`), so tags get their native look back, and removes the palette anchor

## Limits
- Generated colors depend on the tag's exact name: renaming a tag changes its color, and two tags can share one (9 colors).
