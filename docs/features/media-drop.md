# Media drop

Files dropped or pasted in a note go to an `_assets` folder next to it, with PNG and JPG images converted to WebP.

![Media drop](../images/media-drop.webp)

## How to use

- Drop or paste an image, a video, a sound or a document in a note: it is saved to `<note folder>/_assets/` and a link to it is inserted at the cursor.
- On phones and tablets, images arrive by paste only: there is no drag and drop.
- The note moves into its own folder first when it is not there yet, so its media stay with it.
- PNG, JPG and HEIC images are converted to WebP, under a slugified name (`Moodboard.png` → `moodboard.webp`). GIF, SVG and WebP files are kept as they are.
- On a phone or tablet, the longest edge of a converted image is capped at 2048 px, never enlarged: a phone photo still fits the canvas iOS allows. The desktop app keeps the image's full resolution.
- On a WebView that cannot encode WebP (Safari), the image is saved as it is, without a notice.
- In a daily note, only images are taken over, and they go to the attachment folder of Obsidian's settings.
- Supported: `png jpg jpeg gif webp svg heic heif mp4 webm mov avi mp3 wav flac ogg pdf doc docx xls xlsx`. Other files are left to Obsidian.

## Settings

*Settings → Notionalize → Editor*, on by default.

While it is on:

- **Convert images to WebP** (on): PNG and JPG images are converted.
- **WebP quality** (80): from 1 to 100.
- **Convert HEIC images** (on, macOS desktop app only): HEIC and HEIF photos are converted too.

## Limits

- HEIC images are decoded by macOS (`sips`) in the desktop app: on phones, tablets and other computers they are written as they are.
- When a conversion fails, the original file is written and a notice says so.

## What it writes

- The file in `_assets/`, and its link in the note.
- The move of the note into its own folder.
- The three settings, in the plugin's `data.json`.

## Network

None.
