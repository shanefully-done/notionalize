# Board view

A board view for bases: one column per value of a property, cards dragged from one column to another to change their value.

![Board view](../images/board.webp)

## How to use

- In a base, add a view and pick **Board**. It uses the base's **Group by** property, or the **Column property** of its options.
- Drag a card to another column to change its value, or within a column to reorder it (when the view has no sort). Hold Alt/Option while dropping to copy it instead, for a property with several values (tags, lists). On a touch screen, hold a card for a moment, then move it; a quick swipe scrolls the board.
- A note with several values shows in each of their columns.
- Drag columns to reorder them. A column's menu changes its color or hides it; hidden columns are listed at the end of the board.
- "New" at the bottom of a column creates a note with that value.
- Draw a rectangle from an empty area to select cards, or Shift/Cmd-click them. Backspace deletes the selection, Escape clears it.
- Right-click a card, or hold it on a touch screen, for its menu: open in a new tab, open to the right, select, rename, delete.
- "Select" in a card's menu adds the note to the selection and "Deselect" removes it (touch screens have no Shift/Cmd-click). While notes are selected, a Delete button sits at the board's top right on a touch screen.
- Select values on a card open the [select picker](select-property.md). Column colors are shared with the select chips; a tags column takes its [tag color](tag-colors.md) (a picked color first, else the generated one with auto tag colors).

## On a phone

- A column takes the saved width, capped to the screen: rotate the phone and the columns follow. The width saved on a computer applies again on a larger screen.
- A rectangle selection is drawn with a mouse; on a touch screen, use **Select** in a card's menu to add notes to the selection.
- The board scrolls sideways by swiping a column; a swipe at the edge of the board stays in the board rather than turning into the side drawer's back gesture.
- Column actions and the selection's Delete button do not wait for a hover: they are always visible.

## Settings

*Settings → Notionalize → Bases*, on by default.

View options: **Column property**, **Hidden columns**, **Column width**, **Image property** (a cover image on the cards), **Image fit**, **Image aspect ratio**.

## Limits

- Turned off, an open board shows Obsidian's "unknown view type" message; its settings stay in the `.base` file and the view comes back when the feature is on again.
- A drag in progress while the feature is turned off is not cancelled.

## What it writes

- The new value of a moved card, in the note's frontmatter.
- The view settings (column property, column and card order, hidden columns, width, image), in the `.base` file.
- Column colors, in the plugin's `data.json` (`selectColors`).
- Deleted notes go to the trash, as set in Obsidian's settings.

## Network

None.
