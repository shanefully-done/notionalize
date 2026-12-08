# BreadcrumbNavFeature

**File**: `src/features/breadcrumb-nav/breadcrumb-nav.ts`

## Purpose
Clicking a breadcrumb segment in the view header opens the index file of that folder (same name, `.md` or `.base`) instead of doing nothing. On a phone, when Obsidian hides the view header (inline title shown), the same breadcrumb is rendered inside the note, above the title.

## Behavior
- Click on `.view-header-breadcrumb` → opens `segment/segment.md` or `segment/segment.base`
- If no index file → default Obsidian behavior
- `.md` takes priority over `.base`
- Folder note (`X/X.md` or `X/X.base`): the last segment `X` (same as the title) is hidden with its separator
- Phone with *Show inline title* on: the header is hidden, so a row of `.view-header-breadcrumb` segments (one per folder, from the vault root) is rendered above the inline title; clicking a segment opens its folder note as in the header. A file at the vault root shows no row. Other platforms keep only the header breadcrumb

## Implementation
Matches the clicked breadcrumb's index within its container (`.view-header-title-parent`, in the header or the inline row) to the corresponding path segment of the current file. Constructs both possible index file paths and opens whichever exists.

Duplicate segment (`hideDuplicateBreadcrumb.ts`) takes the breadcrumb container and the file: on `file-open`, `layout-change`, `rename` and layout ready, after a `setTimeout` (Obsidian rebuilds the header first), the container whose parent folder has the file's basename gets `.notional-breadcrumb-duplicate` (`display: none`) on its last breadcrumb and separator. Hidden, not removed: the click handler's index matching still works. The header path finds its container in `view.containerEl`; the inline row passes itself.

Inline row (`syncInlineBreadcrumb.ts`): rendered for each `FileView` when `body.is-phone` and the view's `.view-header-title-container` is `display: none` (Obsidian's `.is-phone.show-inline-title` rule). Finds the title with `.inline-title` like `src/features/icons/icons.ts`, inserts the row (`notional-breadcrumb-row view-header-title-parent`) before the icons' `.notional-icon-area` when present, else before the title, and re-applies `hideDuplicateBreadcrumb`. A `MutationObserver` on `document.body` (child nodes matching `.inline-title`, `.notional-icon-area`, `.notional-breadcrumb-row`, `.view-header`; body class changes) re-runs the pass after 50 ms, so a rebuilt title or a late icon area moves the row back. `onunload` clears the timers and removes every `.notional-breadcrumb-row` from all leaves, so nothing remains.

## Note
Works the same as FolderViewFeature but for the breadcrumb bar rather than the sidebar.

## Lifecycle
`Feature` subclass: the click listener, workspace events and observers are registered on the feature. `onunload` clears the pending hide and inline passes, removes every `.notional-breadcrumb-duplicate` and `.notional-breadcrumb-row`, so turning the feature off shows the segments again and leaves no row (e2e: `plugin.e2e.ts`, the feature toggle case).
