# Testing

Three layers, from fastest to slowest. Run the first two before every commit that touches a feature; go through the manual checklist for the features a change touches.

| Layer | Command | What it covers |
|---|---|---|
| Unit | `pnpm test` | Pure logic in `test/unit/` (Vitest, `obsidian` replaced by `test/mocks/obsidian.ts`) |
| End-to-end | `pnpm build && pnpm test:e2e` | User actions in a real Obsidian, `test/e2e/specs/` |
| Manual | this page | What the e2e suite can't drive yet |

`pnpm verify` runs lint, unit, build and e2e quietly, and `pnpm vault:check` checks the build in your own vault (see `AGENTS.md`).

## End-to-end suite

`pnpm test:e2e` launches its own Obsidian, never yours:

- **Profile**: `test/e2e/.cache/userdata` (git-ignored). The first run starts on the installer's app version, waits for the auto-update, then relaunches. Later runs reuse the profile.
- **HOME**: `test/e2e/.cache/home`. Obsidian opens its CLI socket at `~/.obsidian-cli.sock` and removes it on quit: with the real HOME, every run cut the `obsidian` CLI off your app. `--use-mock-keychain` keeps the instance off the login keychain (no "keychain not found" prompt).
- **Vault**: a fresh copy of `test/e2e/vault/` in `test/e2e/.run/vault`, with the current `dist/` build installed. The fixture itself is never modified. Its `app.json` turns native menus off, so context menus are DOM elements a spec can click.
- **Driver**: `test/e2e/harness/ObsidianPage.ts` talks the DevTools protocol directly. Mouse and keyboard go through `Input.dispatch*`, so they are trusted events, like a real user's.
  - Playwright can't attach to Obsidian's Electron: `Browser.setDownloadBehavior` is not supported, and the `--inspect` fuse is disabled.
- **Isolation**: before each test the workspace is reduced to one empty tab. After each test, any uncaught exception or `console.error` fails it.
- **Failures**: a screenshot of the window is saved to `test/e2e/.run/failures/`.
- **Debugging**: `NOTIONAL_E2E_KEEP_OPEN=1 pnpm test:e2e` leaves the instance open (CDP on port 9333) to inspect it. Close it from Obsidian before the next run.

The test instance stays off your screen, so keep working: as soon as its window is up, `hideWindows` makes every window (popouts too) transparent and click-through, and removes the app from the Dock and Cmd+Tab. The windows keep rendering and the tests send events to them directly. Electron activates the app when the window opens: `rememberFrontmostApp` (macOS) gives the focus back to the app that was in front. `NOTIONAL_E2E_SHOW=1` keeps the windows visible to watch a run (implied by `NOTIONAL_E2E_KEEP_OPEN`).

### Writing a spec

- One file per area in `test/e2e/specs/*.e2e.ts`, starting with `const { page } = useObsidian();`.
- Act like a user:
  - `page().click/dblclick/hover/drag(selectorOrPoint)`
  - `page().type(text)`, `page().press(key, modifiers)`
- Read the state with `page().evaluate(() => …)` / `page().waitFor(() => …)`.
- Vault shortcuts live in `test/e2e/harness/workspace.ts`: `openFile`, `openBase`, `createFile`, `readFile`, `frontmatter`.
- Create the notes a test needs inside the test, so specs don't depend on each other.
- Popout windows go in `popout.e2e.ts`, run last (`vitest.e2e.config.ts`): opening one activates the test app (the spec gives the focus back), and with `NOTIONAL_E2E_SHOW` your pointer can disturb the specs after it. Close the popout in a `finally`.

### Mobile emulation

`test/e2e/specs/mobile.e2e.ts` drives the app with its mobile UI on. `emulateMobile(page, { phone: true })` (`test/e2e/harness/mobile.ts`) turns on Obsidian's own mobile mode — `app.emulateMobile`, which writes a localStorage flag and reloads the window, reconnecting through the same CDP target — then adds, through CDP, a 390×844 viewport and touch emulation (`navigator.maxTouchPoints` > 0). `emulateMobile(page, { phone: false })` keeps the mobile UI but drops the viewport override: the app loads at the window size with `Platform.isPhone` false, which is how a tablet (and the dropdown picker) is reached. `setMobileViewport(page, { width, height })` resizes the touch viewport after the mode is on (landscape phone 844×390, tablet 1024×768) and back. `emulateDesktop(page)` clears the metrics and touch, then reloads to the desktop UI; a spec restores it in a `finally`, so a failure does not leave the other specs on a phone.

- Body classes and the app state: `is-mobile` and `is-phone` on `body` (and `is-tablet` after a `phone: false` load), `app.mobileToolbar` and the mobile drawers. This is the plugin's `isMobile()` case (touch screen and (`Platform.isPhone` or width < 768)): bottom sheets, touch handlers and the mobile CSS.
- `Platform.isPhone` is **true** under the phone emulation (`phone: true`): a 844×390 landscape viewport still gets the bottom sheet. It is decided at load, so changing the viewport does not turn the phone into a tablet; only restarting with `phone: false` does. The specs record this in `report.json` (`platform-is-phone`).
- Touch helpers: `page().tap(selectorOrPoint)`, `page().longPress(target, ms)`, `page().swipe(from, to)` and `page().holdDrag(from, to, { holdMs })` (press, hold, move in steps, release) send trusted `Input.dispatchTouchEvent`s. Like a real tap, they also produce the compatibility mouse events.
- Assertions cover: the phone state and every non-`desktopOnly` feature running; the select picker (sheet, double-tap inline edit versus tap, dismissal through the service, handle drag, heights, input attributes, chips, tablet dropdown, mention Open button); the misc screen (format command, base layout and accent tweaks, settings without horizontal overflow, the reading and editing screenshots).
- Emulation limits written in the specs: Obsidian starts a note with its Properties panel collapsed on a phone (the spec expands it through the heading); the synthesized touch click on that heading only focuses it, so a DOM click follows; the fixture Board shows no properties, so the picker's dismissal-on-board case builds its own base with a visible status. One select-property bug is recorded, not asserted: after an inline edit in a base, `src/features/select-property/select-property.ts` re-attaches the observer with `markNoteProperties` only, so later picker writes no longer re-mark cells (a clear leaves `has-chip` on the cell).
- Screenshots and the report go to `test/e2e/.run/mobile/` (`report.json`, one PNG per screen).
- Not emulated: the app stays desktop Electron in Chromium, not iOS WebKit or Android WebView. `Platform.isDesktopApp` (and `isMobileApp`) keep their desktop values, so `desktopOnly` features such as side-peek still run here; a real phone never loads them (the mobile specs disable side-peek and restore it). There is no soft keyboard, no safe-area inset and no device pixel ratio (screenshots stay at 1 dpr).

## Coverage and manual checklist

**E2E** = automated in `test/e2e/specs`, **Unit** = logic in `test/unit`, **Manual** = check by hand after a change to the feature.

| Feature | E2E | Unit | Manual checks |
|---|---|---|---|
| Plugin lifecycle | Load, disable leaves no `notional-*` element, re-enable | `data.json` write queue, `DataStore` (fresh install, current shape) | Changing a setting keeps icons and colors |
| Feature toggles | Every feature runs; one off/on case per migrated feature (`breadcrumb-nav` also checks the saved state, `setFeature` helper); every feature off leaves no `notional-*` element | `FeatureManager`: order, defaults, `requires` cascade, `desktopOnly`, a throwing feature | |
| folder-view | Folder click opens its folder note; off, the click only folds the folder | | Chevron still folds the folder |
| breadcrumb-nav | Duplicate segment hidden, click opens folder note | | `.base` folder note opens from the breadcrumb |
| auto-rename-parent-folder | Renaming `X/X.md` renames `X`; off, the folder stays | | |
| note-template | Template applied to a new empty note; off, the note stays empty | Token replacement | `_template {{YYYY-MM-DD}}.md` names the note |
| folder-page | `/page <name>` creates the folder page and links it; off, no suggestion | | `/base`, `/todo` |
| auto-base-filter | New base gets its folder filter; off, it stays empty and the command is gone | Filter expression | Moved base gets its filter updated; "New" in a base creates the note in its folder |
| database-header | Base title shown; off, it is removed and not injected again; renaming the title renames the folder and its filter, even with auto-rename-parent-folder off | | Inline rename of the base (and its folder) |
| select-property | Pick a value from the chip dropdown; off, chips and markers removed | Seeds (options from bases) | Colors (palette), note properties panel, mobile bottom sheet, double-click inline edit |
| inline-note-rename | Double-click on a name cell renames the note; off, no input | | List view, Escape cancels |
| side-peek | Click in a base opens the panel, Escape or a click on the dimmed area closes; off, the panel closes and clicks open in place | | Resize and width kept, Open as full page, Enter on a selected table cell, still open after restart, "New" button, window still draggable |
| board | Columns per status, card drag changes the status; off, an open board shows the unknown view message, on again it comes back | Columns, order, card order | Column drag, hidden columns, card menu, multi-value (tags) copy |
| timeline | Bar drag moves start and end; hour zoom: end handle writes times and converts the types, timed bar moves by 15 min, click creates a one-hour slot; off, an open timeline shows the unknown view message, on again it comes back | Dates, range, manual order | Resize a bar end, zoom levels, sidebar resize, row reorder, undated notes |
| title-mention | `@` in the title links a note; off, titles and base links show the plain name | Title split | Chip opens the target, target rename follows, mention from a base rename input |
| icons | Header picker saves an icon; off, no icon or wrapper left, native tab icon back | | Icons in explorer, tabs, links (reading and live preview), emoji tab, favicon from a `url` property, remove |
| reskin-search | Quick switcher shows name + folder; off, native items | | Link suggestions (`[[`) |
| prettier | Cmd+S formats the note; off, Cmd+S saves it as it is | | Cursor and scroll kept |
| media-drop | Pasted GIF goes to `_assets/`; off, it is left alone | Filename slug | Drop and paste an image → `<note>/_assets/` + WebP; HEIC on macOS; daily note uses the attachment folder |
| tag-colors | Off, a colored tag loses its color; on again, it gets it back; in a popout too, with the right-click palette | | Right-click a tag → color; command "Set tag color" |
| table-clipboard | A copy at `<body>` reaches the focused table; off, it does not | | Cmd+C / Cmd+V on keyboard-selected table cells |
| hide-base-extension | Off restores ".base" in the links, on hides it again | | Links to `.base` files show no extension inside a base |
| base-own-context | Off restores the native controller method, on patches it again | | A base in a tab keeps `this` when another note becomes active |
| mobile emulation | Phone body/viewport/touch, every non-desktopOnly feature running, desktop restored after each test | | |
| mobile select picker | Sheet with its options, tap versus double-tap, note property chip, dismissal with the feature off, handle drag, heights, input attributes, chips, tablet dropdown, mention Open button | | |
| mobile misc | Format command, base layout and accent tweaks, settings without horizontal overflow, reading and editing screens | | |
