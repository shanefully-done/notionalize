# FolderViewFeature

**File**: `src/features/folder-view/folder-view.ts`

## Purpose
When clicking on a folder name in the sidebar, opens the index file of that folder (same name as folder, `.md` or `.base`) instead of toggling expand/collapse.

## Behavior
- Click on folder title text → opens `folderName/folderName.md` or `folderName/folderName.base`
- If no index file exists → default Obsidian behavior (toggle)
- `.md` takes priority over `.base`
- Chevron (`.collapse-icon`) → native toggle
- Mobile app: opening the folder note also collapses the left and right sidebar drawers, since Obsidian's own click handler (which does that) no longer runs

## Implementation
`Feature` subclass: one click listener on `document` (capture phase) registered with `this.registerDomEvent`, removed when the feature is turned off. Reads `data-path` of the clicked `.nav-folder-title` and looks the folder note up (`findFolderNote`).

`decideFolderClick.ts` is the pure decision (`hasChevronTarget`, `hasFolderNote`, `isMobileApp` → open / stop propagation / collapse drawers; unit test `test/unit/misc/folderClick.test.ts`). The note lookup happens **before** `stopPropagation`: only a click that opens a folder note swallows the event. A folder without a folder note leaves the click to Obsidian's delegated handler, which toggles the folder on the bubbling click (the docs promise that native toggle; on a phone the name is the main tap target).
