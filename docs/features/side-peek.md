# Side peek

Notes opened from a base open in a panel on the right, over the base, like Notion's side peek.

![Side peek](../images/side-peek.webp)

## How to use

- Click a note in any base view (table, cards, list, board, timeline), or create one with "New": it opens in the panel. The page behind is dimmed and not interactive; Escape, the close button at the top left of the panel, or a click on the dimmed area closes it.
- The panel is a real tab: the note is edited as usual, and links clicked inside it open in the panel.
- **Open as full page** (or Cmd/Ctrl+Enter) opens the note in the tab behind.
- Drag the left border to resize it: the width is kept for every side peek.
- In a table, select the name cell with the arrow keys and press Enter to open the note in the panel.
- Cmd/Ctrl-click, Shift-click and middle click keep Obsidian's behavior (new tab).
- An open panel is still open after restarting Obsidian.

## Settings

*Settings → Notionalize → Bases*, on by default. Desktop app only: phones and tablets keep Obsidian's behavior.

## Limits

- Relies on Obsidian internals (tab groups, leaf ids, the "New" button menu), which can change with an Obsidian release.
- Drag the window by the top strip of the dimmed area (frameless windows): a press there moves the window and doesn't close the panel. Anywhere else in the dimmed area, a click closes it.
- After a restart, the panel can show for a frame as a split before becoming the side peek again.

## What it writes

- The panel width and the open panel, in the vault's local storage (on this device only).

## Network

None.
