# Colors service

**Files**: `src/services/colors/` (`ColorStore.ts`, `resolveTagColor.ts`, `getAutoTagColor.ts`, `palette/`, `constants.ts`)

## Purpose
The value → Notion color map shared by select chips, board columns and tag colors, and the only palette UI. Always loaded, so these features depend on it and never on each other.

## Behavior
- `ColorStore` (created in `main.ts` from the `DataStore`): `get(value)`, `tagColor(value)`, `set(value, color | null)`, `onChange(listener)` (returns its unsubscribe), `refresh()` (re-emits a change after a setting that alters resolution). Keys are lowercased values, tags without `#`. The `map` object is never replaced: features may keep a reference to it. It has no prototype and holds only colors of `NOTION_COLORS` (`readColorMap.ts`, on load and in `set`): a value named `constructor` has no color, and a color from a hand-edited `data.json` never reaches a class name.
- `tagColor(value)` is for tags only: the color picked for it (stored map) first, else the one generated from its name while `settings.autoTagColors` is on. `resolveTagColor.ts` makes that choice (`auto-` prefix on generated colors), `getAutoTagColor.ts` hashes the key (FNV-1a) into the 9 `AUTO_TAG_COLORS`. Generated names live in their own `--notional-auto-tag-*` variables (`styles/_notion-colors.scss`), never the palette's.
- Persisted under `selectColors` in `data.json` (`DataStore.write`).
- `NotionColor` (`constants.ts`): the 23 colors of values (`styles/_notion-colors.scss`), same hues as the icon palette (`IconColor`, icons feature) plus Notion's original 9. The icon palette colors are a superset used for glyphs only.
- `palette/openColorPalette`: floating palette anchored on an element, in that element's window (popouts); `palette/renderSwatches`: the swatch row, also used inline in the select bottom sheet. One palette open at a time (`paletteState`), closed by `dismissColorPalette`.
- Class helpers: `chipClass`, `tagColorClass`, `swatchClass`; `data-notion-color` attribute (`ATTRS`), holding `auto-<name>` for a generated color.

## Users
select-property (chips), board (columns, tag values on cards), timeline (tag values on bars), tag-colors, the select picker service.
