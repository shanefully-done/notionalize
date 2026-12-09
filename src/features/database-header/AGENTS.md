# DatabaseHeaderFeature

**File**: `src/features/database-header/database-header.ts`

## Purpose
Injects an editable title header into `.base` file views, allowing renaming of the database and its parent folder directly from the view.

## Behavior
- Shown in **every** open `.base` view, focused or not (split screens, side peek next to a base…)
- Header displays the file's basename as a `contenteditable` span
- The title has `autocapitalize="off"`, `autocorrect="off"`, `autocomplete="off"`, `enterkeyhint="done"`, `role="textbox"` and `aria-label="Database name"`, so a phone keyboard does not rewrite the name; blur commits the rename (Enter blurs, and the mobile keyboard's Done key leaves the field)
- Enter / blur → renames the file, then the parent folder when it was named like the base (`src/utils/renameNoteFolder.ts`, shared with `AutoRenameParentFolderFeature`, so it works with that feature off; a rename in progress is shared, the folder is renamed once). Folder last: renaming it first made the rename handlers of the base (auto-base-filter, `onFolderRenamed`) read it at a path it was leaving (ENOENT)
- Escape → resets to original name
- If Obsidian removes the header from the DOM (e.g. view refresh), a `MutationObserver` reinjects it
- A phone keeps the compact sticky header in portrait and landscape (`body.is-phone` rules after the `desktop` block in `styles/notional-db-header.scss`: sticky position, 8 px padding, 1ch inline padding, 20 px title, since landscape is 768 px wide or more); under `@media (pointer: coarse)` the focused title gets an accent outline, as there is no hover
- On mobile (`body.is-mobile`: phone or tablet) the native view header title of a base leaf only (`.workspace-leaf-content[data-type="bases"] .view-header-title`) is hidden, so the name is not shown twice — the bar and its buttons stay and a note keeps its own header title; the rule is gated by the feature class on `body`, so turning the feature off brings the native title back
- The former mobile rule offsetting Bases' toolbar (`top: $db-header-height-mobile` on `.view-content:has(.notional-db-header) .bases-header`) was removed: `.bases-header` is not positioned in Obsidian 1.15, so the rule did nothing

## Folder rename cascade
When the parent folder is renamed (by the header or `AutoRenameParentFolderFeature`), this feature listens to `vault.rename` on folders and updates the `filter:` expression in all `.base` files inside that folder to reflect the new path.

## Implementation
- `syncHeaders()` (layout ready, `file-open`, `layout-change`, base rename) walks all `bases` leaves and ensures each view's `contentEl` (`.view-content`) has its header, refreshing the title when the view switched to another base or the base was renamed
- Never tied to the active leaf: an earlier version kept a single header for `getLeaf(false)`, so focusing another split removed it from the base
- `createHeader.ts` builds the title; the file is read from the view at edit time
- One `MutationObserver` per view content re-adds a removed header; observers of closed views are dropped on the next sync
- Extends `Feature`: turned off, `onunload` disconnects the observers and removes every header
- `onFolderRenamed()` points the folder rule of every `.base` inside the renamed folder at its own new folder (`replaceFolderFilter()`), nested bases included
