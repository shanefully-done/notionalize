# Visual tweaks

**Files**: `src/features/visual-tweaks/visual-tweaks.ts`, `styles/visual-tweaks/<group>.scss`, registry entries `tweak-<group>` (section *Visual tweaks*).

- The former always-on theme, split in groups that are each a feature without behavior: `VisualTweakFeature` only gets the body class `notional-feature-tweak-<group>` from `Feature`, which turns its stylesheet on.
- All off by default.
- Groups: `accent` (grey accent, the "Accent color" setting still wins), `dark-background` (near black surfaces in dark mode), `typography` (heading sizes, links, note margins, code blocks), `tabs` (raised active tab), `properties` (Properties panel), `bases-layout` (bases on the note margins, tables, lists, cards). `board.scss` and `timeline.scss` compensate the bases layout padding under the same class.
- `accent`: dark mode sets a plain `--interactive-accent` first, then the half-transparent `color-mix(in srgb, var(--color-accent) 50%, transparent)` value inside `@supports (color: color-mix(…))`: WebKit before iOS 16.2 / Chrome 111 lacks `color-mix()` and would otherwise give accent-filled controls no background.
- `bases-layout`: on phones (`body.is-phone:where(.notional-feature-tweak-bases-layout)`), `.bases-list-item-properties` gets `max-height: none` and `overflow: visible`, so the properties clipped from the one-line row wrap below it: a phone has no hover to reveal them.
- Every rule keeps the specificity it had in the old theme (`:where(...)`): the cascade against Obsidian's `.theme-*` rules depends on it.
- e2e: `test/e2e/specs/visual-tweaks.e2e.ts` turns each tweak off alone and checks a computed value of its own (and none of the others) changes.

## Limits

- Rules target Obsidian's own classes (`.bases-*`, `.metadata-*`, `.workspace-tab-header-*`, `.cm-header-*`), which can change with Obsidian releases.
