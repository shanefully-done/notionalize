# Grey accent

A grey accent color in both themes, lighter in dark mode, instead of Obsidian's purple: links, checkboxes, buttons and selections.

![Grey accent: off, then on](../images/tweak-accent.webp)

*The image turns the tweak off, then on again.*

## How to use

Turn it on in *Settings → Notionalize → Visual tweaks* (off by default). It only changes styles: turning it off gives Obsidian's look back. The accent color chosen in *Settings → Appearance* still wins over it.

## Limits

- The lighter dark-mode accent uses `color-mix()`, missing before iOS 16.2 / Chrome 111: there the plain accent color is used.
- Styles Obsidian's own interface (its `.bases-*`, `.metadata-*`, tab and heading classes), which can change with an Obsidian release, as can a community theme.

## What it writes

Nothing.

## Network

None.
