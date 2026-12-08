# Tag colors

Give tags a color, the same palette as the select chips.

![Tag colors](../images/tag-colors.webp)

## How to use

- Right-click a tag (long press on a phone) → **Change color**, then pick a color.
- Or run the command **Set tag color**, pick a tag, then its color.
- Tags take their color everywhere: in notes, in the editor, in properties, in popout windows.

## Settings

*Settings → Notionalize → Properties*, on by default.

- **Auto tag colors** (off by default): each tag gets a color generated from its name, the same on every device and across restarts. While it is on, the **Change color** item and the **Set tag color** command are hidden, and the color picked for a tag before is ignored.

## What it writes

The tag colors picked by hand, in the plugin's `data.json` (`selectColors`, shared with the select chips). Auto tag colors writes nothing per tag: only the setting itself is stored.

## Limits

- Auto tag colors has 9 colors for all tags: a renamed tag changes color, and two tags can share one.
- The editor shows an auto color once the tag is in the vault's tag list (a brand-new tag colors on its next save).

## Network

None.
