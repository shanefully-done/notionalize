# Format on save

Each time you save a note (Cmd/Ctrl+S), it is formatted with [Prettier](https://prettier.io).

![Format on save](../images/prettier.webp)

## How to use

- Press Cmd/Ctrl+S: list markers, headings, blank lines, rules and trailing spaces are normalized, then the note is saved.
- On a phone, run the command **Format current note** from the command palette or add it to the mobile toolbar: Obsidian autosaves there, so there is no Cmd/Ctrl+S to format.
- Paragraphs are never rewrapped (`proseWrap: preserve`). The cursor and the scroll position stay where they were.

## Settings

*Settings → Notionalize → Editor*, off by default.

## Limits

- Only the save command and **Format current note** format the note: Obsidian's automatic saves don't.
- When formatting fails, the note is saved as it is.

## What it writes

The formatted note.

## Network

None.
