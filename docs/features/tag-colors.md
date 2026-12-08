# Tag colors

Give tags a color, the same palette as the select chips.

![Tag colors](../images/tag-colors.webp)

## How to use

- Right-click a tag (or press and hold it for half a second on a touch screen), choose **Change color**, then pick a color.
- Or run the command **Set tag color**, pick a tag, then its color.
- Tags take their color everywhere: in notes, in the editor, in properties, in popout windows.

## Settings

*Settings → Notionalize → Properties*, on by default.

- **Auto tag colors** (off by default): every tag without a picked color gets one generated from its name, the same on every device and across restarts. A color picked with **Change color** or **Set tag color** still wins; clear it (the **No color** swatch) to fall back to the generated one.

## What it writes

The tag colors picked by hand, in the plugin's `data.json` (`selectColors`, shared with the select chips). Auto tag colors writes nothing per tag: only the setting itself is stored.

## Limits

- Auto tag colors has 9 colors for all tags: renaming a tag without a picked color changes it, and two tags can share one.
- The editor shows a generated color once the tag is in the vault's tag list (a brand-new tag colors on its next save).
- Tag columns of a board and tag values on board cards and timeline bars use the same colors.

## Network

None.
