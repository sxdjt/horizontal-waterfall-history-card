# Changelog

## [Unreleased]

## [2026.11.30] - 2026-11-30

### Fixed

- With rows set in a sections view's Layout tab (`grid_options.rows`) and more entities than fit those rows, the extra entity rows drew below the card's border and over the card below (at 2 rows, the third entity row). The card now fills its rows and cuts off what does not fit at its edge; give it more rows to see every entity. Without set rows the card is as tall as its entities, as before.

## [2026.11.28] - 2026-11-28

Stable release of the 2026.11.26-beta.1 pre-release (details in its entry below). The README option tables now list required options first, then the rest A-Z.

## [2026.11.26-beta.1] - 2026-11-26 (pre-release)

### Fixed
- After saving an edit, the dashboard card fetched no history: a newly added entity stayed empty until one of the card's entities changed state, and a changed `hours` or `intervals` kept the old bars until the next scheduled refresh. The card now refetches straight away.
- The first load sent every history request twice.
- When two history requests for an entity overlapped, the one that answered last won, so an older answer could replace newer bars.
- Visual editor: clearing a number field (Time Window, Intervals, Bar Height, Decimal Places, Label Count, Cell Gap, and the per-entity overrides) removes the setting. Home Assistant reports a cleared field as empty, which the editor saved as `NaN` (`.nan` in the YAML).
- Sections view: the card was a fixed 3 rows tall, so a card with more than one entity drew its rows outside the card, under the card below (worst at phone width). The card is now exactly as tall as its entities (it can no longer be given a fixed height in the layout tab).

## [2026.11.25] - 2026-11-25

Major update. This release combines the 2026.11.24b1, 2026.11.24b2 and 2026.11.25b1 pre-releases (details in their entries below).  A significant number of updates were made throughout the card to address subtle, previously undiscovered issues.  **Please be sure to test carefully**.

### Added
- `attribute` option (card-level and per-entity): chart an entity attribute instead of its state, e.g. `attribute: hvac_action`. Text values use `state_colors`, numbers use `thresholds`, booleans show as `on/off`. Per-entity `attribute: state` opts one entity out. See "Tracking an Attribute" in the README.  Thank you @sogehige (PR #86)!
- Default colors for `attribute: hvac_action` when no `state_colors` is set.  Any other text attribute shows a blank bar until you add `state_colors` for it.
- `show_title` option and a Show Title switch in the editor. `title: ''` also hides the header.

**IMPORTANT NOTE:** In `attribute` mode, each refresh fetches **full history** with attributes, so long `hours` windows on frequently updating entities mean larger history requests.  Please pay attention to your system performance; YMMV.

### Fixed
- Numeric sensors reading exactly 0 or 1 (e.g. PM2.5 = 1.0, 0 W) showed as "Off"/"On". They now show the number. A sensor that uses 0/1 for off/on can opt back in with a per-entity `color_on`/`color_off`, `binary_colors` or `state_on`/`state_off`.
- Numeric sensors on a card with a card-level `state_colors` map were shown as map states.
- `default_value` now fills only segments with no data, instead of replacing the state between changes.
- Editor: hours, intervals and label count no longer cap values the card accepts; per-entity Decimal Places can be set to 0.
- Stale per-entity history cache entries are pruned.

### Removed
- Unused `min_value` and `max_value` options. They had no effect; configs that set them keep working.

### Other
- README shortened and corrected, with a new Thresholds and Gradient section.
- Added a full-coverage test suite (`npm test`).
- Removed the unused `@rollup/plugin-terser` dev dependency. The shipped JS is unchanged.

## [2026.11.25b1] - 2026-11-25 (pre-release)

### Added
- `show_title` option and a Show Title switch in the visual editor (Display Options) to hide the card header. In the editor, clearing the Card Title field restores the default title, so the switch is how to hide the header there.
- Automated test suite (`npm test`, Node's built-in runner, no new dependencies) covering every card and editor function against the built bundle. See `tests/README.md`.

### Removed
- Per-entity `height` and `compact` from the config type. They were never applied: both options are card-level only.
- Unused `min_value` and `max_value` options. They set the color scale in the original 2025 card, which thresholds replaced, and have had no effect since. Configs that still set them keep working; the keys are ignored.

### Fixed
- Visual editor: the hours, intervals and label count fields (card-level and per-entity) no longer limit values the card accepts. Hours were capped at 168 and intervals at 24-96, so configs like the README's two-week example (`hours: 336`, `intervals: 14`) showed as out of range. Each field now only requires 1 or more.
- `title: ''` now hides the card header. An empty title used to fall back to "History". A missing title still defaults to "History", and the visual editor shows an empty title as empty.
- `default_value` (YAML only) now fills only segments with no data: time before the entity's first recorded state, or an entity with no history and no current value. It used to fill every segment without a recorded change, so the bar showed the default between changes instead of the state the entity was in.
- A numeric attribute (e.g. `attribute: current_temperature`) on a card with a `state_colors` map could be colored as map states after a history refresh while its entity was unavailable. The card now keeps the attribute's previous classification while the entity is unknown or unavailable.
- Visual editor: the per-entity Decimal Places field can be set to 0. It was stored as "inherit".
- A numeric sensor on a card with a card-level `state_colors` map was colored and labeled as a state: a reading of 2 showed as the map's third state. Numeric states that match no map key now keep their value, unit and numeric thresholds. Maps with numeric keys (e.g. `'1'`, `'2'`) still color matching states.
- A numeric sensor reading exactly 0 or 1 with no `thresholds` (e.g. PM2.5 = 1.0, or 0 W) was shown as "Off"/"On" in binary colors. It now shows the number and uses the numeric thresholds. A sensor that reports `0`/`1` to mean off/on can opt back into binary display with a per-entity `color_on`/`color_off`, `binary_colors` or `state_on`/`state_off`.

## [2026.11.24b2] - 2026-11-24 (pre-release)

### Added
- Default colors for `attribute: hvac_action` when no `state_colors` is set (`off`, `idle`, `fan`, `drying`, `defrosting`, `preheating`, `cooling`, `heating`). Previously the bar was blank without a `state_colors` map, because unmapped attribute values render as no data.

## [2026.11.24b1] - 2026-11-24 (pre-release)

### Added
- `attribute` option (global and per-entity): track an entity attribute instead of the state, e.g. `attribute: hvac_action` on `climate.koupelna` to chart `heating`/`idle` (PR #86 by sogehige). Attribute values are matched against `state_colors` like states; unmapped attribute values render as no data; the entity's own unknown/unavailable state still takes precedence. In attribute mode history is fetched with `significant_changes_only=0` (the endpoint defaults the filter to on when the parameter is absent) so attribute-only updates are recorded, and each (entity, attribute, offset) combination gets its own cache entry.
- Numeric and boolean attribute values are treated as readings: numbers use `thresholds`, booleans map to binary on/off, and neither is colored with `state_colors`. Numeric attribute values show no unit unless `unit` is set, because the entity's `unit_of_measurement` describes its state, not the attribute.
- Per-entity `attribute: state` keyword: track the state for one entity while a card-level `attribute` is set (also the visual-editor opt-out path).

### Fixed
- Stale per-entity history cache entries (entity/attribute/offset removed from the config) are now pruned.

### Changed
- Removed the unused `@rollup/plugin-terser` development dependency. The build never used it, so the shipped JS is unchanged.

## [2026.11.12] - 2026-11-12

Accessibility improvements (screen reader).

### Fixed
- Visual editor: switches are announced by name in current Home Assistant.

## [2026.11.11] - 2026-11-11

### Fixed
- Visual editor: binary and unknown/unavailable state color fields now show an error for invalid colors.
- Keyboard: each entity name is a button, so more-info opens with Enter or Space.
- "Entity not found" message on the card now meets 4.5:1 text contrast. The text uses the theme's primary text color, with a red bar, alert icon and "Error:" prefix (previously red text, about 4.3:1 on white).

## [2026.11.10.1] - 2026-11-10

### Fixed
- Visual editor: optional fields no longer show a required asterisk (*). Only each entity's Entity picker is marked required (WCAG 3.3.2).

### Changed
- Visual editor: the invalid-color message in threshold and state-color rows is now marked as an error (red bar, alert icon, bold "Error:" prefix) and names the field. The message also lists `var(--token)` as an accepted format.

## [2026.11.10] - 2026-11-10

### Fixed
- Visual editor accessibility (WCAG 2.x AA):
  - Threshold and state-color inputs now have accessible names (previously only a placeholder or nothing).
  - Display toggles now announce their label to screen readers.
  - Input borders now meet 3:1 non-text contrast.
  - Replaced deprecated `mwc-button` with `ha-button`.
  - Each Remove button now has a distinct accessible name (e.g. "Remove threshold 2").
  - Focus moves to the list's Add button after a row is removed, instead of being lost.
  - Invalid colors in threshold and state-color rows now show an inline error.

## [2026.10.15] - 2026-10-15

Stable release of the 2026.10.14b1 pre-release.

### Fixed
- Card-level `state_colors` is now applied. Previously the card-level map was dropped when the config loaded, so multi-state entities (e.g. `input_select`) were only colored when `state_colors` was repeated on every entity (discussion #85).

### Changed
- README: documented that `inline_layout` hides the time labels (so `show_labels` has no effect there), that unrecognized `label_format` values fall back to `24h`, and that `state_colors` list order ranks states lowest to highest for `interval_value: min`/`max` (the HVAC section previously said order had no effect). Added a card-level `state_colors` example.
- Dependency maintenance: bumped `brace-expansion` 5.0.9 -> 5.0.12 to clear a high-severity advisory (GHSA-q2hr-2g5m-vwhr). Dev/build dependency only.

## [2026.10.14b1] - 2026-10-14 (pre-release)

### Fixed
- Card-level `state_colors` is now applied. Previously the card-level map was dropped when the config loaded, so multi-state entities (e.g. `input_select`) were only colored when `state_colors` was repeated on every entity (discussion #85).

### Changed
- Dependency maintenance: bumped `brace-expansion` 5.0.9 -> 5.0.12 to clear a new high-severity advisory (GHSA-q2hr-2g5m-vwhr). Dev/build dependency only.

## [2026.9.1] - 2026-09-01

### Fixed
- Hover tooltips now always show clock times (e.g. `Sun 21:01 - 21:46`) instead of switching to relative times (`12.0h ago`) whenever `hours` was set above 24. The tooltip is the detail view for a single cell, so it no longer depends on the size of the window being charted. Charts with `start_offset` set were affected the same way and are also fixed.
- On spans longer than 24 hours the tooltip now prefixes the weekday, so cells exactly a day apart are no longer indistinguishable.
- The `console.info` version banner was hardcoded and had drifted to the previous release's version.

### Changed
- Documented in the README that `label_format` applies to the time labels under the bar only, not to the hover tooltip.

## [2026.8.3] - 2026-08-03

### Added
- Themable typography via CSS variables. Every typographic property (font size, weight, letter spacing, text transform, color) for the header, entity names, current values, time labels, and min/max label now reads a `--waterfall-*` custom property that can be set from a theme, a `card_mod` block, or anywhere else that cascades into the card. The `--waterfall-value-*` group falls back to its `--waterfall-entity-name-*` counterpart, preserving the shared name/value styling. See the new "Styling: CSS Variables" section in the README. Defaults are unchanged: with no variable set, the card looks exactly as before. Thanks to @superflyer11 for the contribution (PR #83).

### Changed
- Dependency maintenance: bumped `brace-expansion` 5.0.8 -> 5.0.9 to clear a new high-severity advisory (GHSA-rgw5-rvv9-x895) that superseded the prior mitigation. Dev/build dependency only; the shipped bundle is unchanged aside from the version banner.

### Fixed
- The bundle's first-line banner now reads the version from `package.json` instead of a hardcoded string, which had been stuck at `v4.9.0` since that release and no longer matched the file it labelled.

## [2026.7.25] - 2026-07-25

### Changed
- Version-only release to correct a versioning mistake. This card was switched from CalVer (`2026.x`) to SemVer (`4.x`) and back, which broke HACS update detection (HACS compares versions numerically, so `2026.x` outranks `4.x` and installs pinned to an earlier CalVer build stopped seeing new releases). Returning to CalVer with a later date restores a single monotonic version line so updates flow normally again. No functional changes to the card.

## [4.9.0] - 2026-07-20

### Fixed
- Custom Icon override now takes effect. The configured `icon` (per-entity, then card-level) was being ignored; icon resolution only read the entity's own `icon` attribute before falling back to a domain default. A value like `mdi:power-cycle` set in the editor's "Custom Icon" field now renders as expected (issue #82).

### Changed
- Reverted to SemVer versioning (`X.Y.Z`); this release follows the CalVer releases `2026.7.6` and `2026.7.18`, continuing from `4.8.0`.

## [2026.7.18] - 2026-07-18

### Fixed
- Card no longer paints history bars for periods before an entity existed (issue #81). Removed the backward-fill pass, which copied the first recorded value backward into every leading empty bucket and fabricated data for time the sensor had no state. Buckets with no data now render as an empty (transparent) track.

### Changed
- Tooltip for buckets with no data now reads "No data" instead of the error-loading message.

## [2026.7.6] - 2026-07-06

### Changed
- Adopted CalVer versioning (`YYYY.M.D`); this release follows 4.8.0.
- Updated dev/build dependencies: rollup 4.60.3 -> 4.62.2, eslint 10.3.0 -> 10.6.0, typescript-eslint 8.59.3 -> 8.63.0, lit 3.3.2 -> 3.3.3, @rollup/plugin-commonjs 29.0.2 -> 29.0.3. No functional changes; Lit is loaded from CDN at runtime, so the shipped bundle is unchanged aside from the version banner.

## [4.8.0] - 2026-06-12

### Added
- Card picker thumbnail: `preview: true` added to card registration so HA renders a live preview in the "Add Card" dialog. `getStubConfig()` now accepts the `hass` object and selects a real sensor entity for a meaningful preview.

## [4.7.0] - 2026-06-04

### Added
- `label_count` option: control the number of time labels under the waterfall bar. `1` (default) = start + end only; `2` = start + midpoint + end; up to `hours` segments. Supported at card and per-entity level.
- `label_format` option: choose between `relative` (default, e.g. `24h ago`, `Now`), `24h` (e.g. `14:30`), or `12h` (e.g. `2:30 PM`) label styles. Supported at card and per-entity level.

### Fixed
- Min/max mode: `initialState` (the pre-window carry-over value) was excluded from bucket 0's extreme calculation when bucket 0 had any readings, causing incorrect min/max for that bucket.
- Min/max mode: forward and backward fill propagated the bucket's extreme value (e.g. peak 70) into empty adjacent buckets instead of the actual stable carry-over state (e.g. last reading 67).

Thanks to [@olpal](https://github.com/olpal) for both contributions.

## [4.6.0] - 2026-06-02

### Added
- `state_colors` option: map HA state strings to distinct colors for multi-state entities such as HVAC modes (`cool`, `heat`, `fan_only`, `idle`, `off`). Supported at both card level and per-entity level. Visual editor support included (issue #78).

## [4.5.3] - 2026-05-13

### Fixed
- Replace deprecated `ha-textfield` with `ha-selector` in visual editor for compatibility with HA 2026.5.1+

### Changed
- Add ESLint; fix unused imports in editor and card source files

## [4.5.2] - 2026-05-03

### Added
- `cell_gap` option (integer, pixels, default `1`) - controls the gap between bar segments. Set to `0` to eliminate gaps, which resolves the zebra-stripe appearance on e-ink and high-contrast themes (issue #77).

### Fixed
- Gap background now uses `--divider-color` CSS variable instead of a hardcoded dark `rgba(0,0,0,0.35)`, so it inherits from the active HA theme correctly.

---

## [4.5.1] - 2026-04-30

### Changed
- Updated README

---

## [4.5.0] - 2026-04-30

### Fixed
- Dark mode text contrast: entity names, current values, time labels, and min/max labels now use `--primary-text-color` instead of the dimmed `--secondary-text-color`
- Inline layout: removed fixed `min-width` reservations on name and value columns; widths now sync dynamically to the widest content across all rows
- Icon rendering: set `--mdc-icon-size` so `ha-icon` respects the configured size; icons now vertically centre-align with entity name labels in both standard and inline layouts

---

## [4.5.0-beta.2] - 2026-04-29

### Changed
- Removed horizontal separator lines between entity rows and below the card header - reduces visual clutter

---

## [4.5.0-beta.1] - 2026-04-29

### Changed
- **Refined Data Instrument visual redesign** - CSS-only changes, no config schema changes.
  - Card header: recedes to small-caps uppercase tracked label with a hairline rule below; color shifts to secondary text so the data takes priority
  - Entity names: condensed uppercase with letter-spacing (instrument label style)
  - Current values: tabular-nums / lining-nums so digits don't shift width when values change; weight reduced from bold to medium
  - Bar chart: replaced per-bar `border-right` separators with `gap: 1px` on the flex container; the container's dark background shows through as clean tick-mark divisions
  - Bar segments: `filter: brightness(1.18)` hover feedback replaces no feedback
  - Entity rows: hairline `border-top` dividers between rows (replaces pure margin spacing)
  - Icons: reduced from 20px to 14px at 45% opacity - locator markers, not primary elements
  - Time labels: 9.5px monospace-style with letter-spacing and 70% opacity
  - Inline layout: same improvements plus hairline separators between rows and tabular-nums on inline values
  - Default threshold colors tightened: more saturated / less pastel for numeric sensors; binary off-state deepened to dark blue-gray (`#2d3245`), on-state to electric blue (`#4a9eff`)

---

## [4.4.1] - 2026-04-29

### Fixed
- Issue #76: Numeric sensors whose current value is exactly 0 or 1 (e.g. PM2.5 = 1.0 ug/m3) were incorrectly displayed as "On"/"Off" instead of their numeric value. The binary display path in `displayState` now mirrors the existing guard in `getColorForValue`: it only applies when no thresholds are configured. Sensors with thresholds are always treated as numeric.

---

## [4.4.0] - 2026-04-12

### Added
- **Custom state matching for non-binary entities**: `state_on` and `state_off` now match against the raw HA state string in addition to serving as display labels. This enables tracking of entities like `person.*` (states: `home`/`not_home`), `device_tracker.*`, `cover.*`, `alarm_control_panel.*`, and any other entity whose states are not `on`/`off`.

### Fixed
- Sections view sizing: added `getGridOptions()` and `height: 100%` so the card renders correctly in HA dashboard sections layout.

---

## [4.3.0] - 2026-04-06

### Added
- **Interval Value Mode** (`interval_value`): New option to control which value represents each time bucket when multiple state changes occur within it
  - `last` (default) - final recorded value in the bucket (prior behavior, no breaking change)
  - `min` - lowest value in the bucket; reveals brief dips (e.g., latency dropping to 0, brief signal loss)
  - `max` - highest value in the bucket; reveals brief spikes and transient activations (e.g., a door that opened and closed within one bucket)
  - Configurable globally or per-entity
  - Available in the visual editor under Basic Settings (global) and entity Advanced Overrides (per-entity)

### Fixed
- Issue #71: Short-lived state changes within a time bucket were silently overwritten by the final value in that bucket. With `interval_value: min` or `interval_value: max`, brief but meaningful events are now visible.
- HA 2026.4 compatibility: binary sensor history going blank after first refresh cycle.
  - Root cause: HA 2026.4 returns an empty array `[]` from the history API for entities that have not changed recently, rather than an initial state point. An empty array is truthy in JS, so the card ran `processHistoryData([])`, produced all-null buckets, and blanked the chart.
  - Fix: three-way response handling in `updateCard()`:
    1. Non-empty response - process normally (no behavior change)
    2. Empty response + no cache (first load for a stable entity) - backfill all buckets with current state so stable sensors show a solid bar instead of blank
    3. Empty response + cache exists (refresh) - preserve cached data; critical for `interval_value: max/min` users where brief events must survive refresh cycles

### Changed
- Dependency updates; TypeScript 6 compatibility fixes

### Notes
- `interval_value: last` is 100% backwards compatible; default behavior is unchanged
- Special sentinel values (unknown/unavailable) are excluded from min/max comparison

---

## [4.3.0-beta.2] - 2026-04-03

### Added
- `interval_value` option documented in README with usage guide, behavior table, and per-entity examples

### Fixed
- Build banner no longer includes a "Last changed" timestamp

### Changed
- Dependency updates; TypeScript 6 compatibility fixes

---

## [4.3.0-beta.1] - 2026-03-12

### Added
- `interval_value` option (`last` / `min` / `max`) to control bucket value representation

### Fixed
- Issue #71: Short-lived state changes within a time bucket were silently overwritten

---

## [4.2.0] - 2026-01-18

### Added
- **Start Offset Feature**: New `start_offset` option to view historical time windows
  - Set `start_offset: 24` to view data from 24-48 hours ago instead of 0-24 hours ago
  - Configurable both globally and per-entity
  - Allows displaying the same entity multiple times with different time offsets
  - Useful for comparing today's data with yesterday's data side-by-side
  - Time labels automatically adjust to show correct ranges (e.g., "48h ago" to "24h ago")
  - Historical (offset) data uses longer refresh intervals since it changes less frequently

### Technical Details
- Composite cache keys (`entityId_startOffset`) support same entity with different offsets
- Offset entities don't append current state (they display historical data only)
- Refresh interval for offset data is 4x longer than real-time data

### Backwards Compatibility
- 100% backwards compatible with v4.1 and earlier
- Default `start_offset: 0` maintains existing behavior
- No breaking changes

---

## [4.1.1-beta] - 2025-12-24

### Fixed
- Issue #67: Zero values now properly captured in Min/Max calculations
  - Removed `skip_initial_state` parameter from history API call
  - Initial state at beginning of time window is now included
  - Added safety checks for edge cases where all values are null/unavailable

BETA RELEASE: Testing fix for GitHub issue #67 before production release.

## [4.1.0-beta] - 2025-12-14

### Added
- **Last Different State for Binary Entities**: State changes are now captured reliably
  - Shows the last state that differs from the interval's starting state
  - Captures transient events like doors briefly opened, lights toggled, or motion briefly detected
  - Example: Closed→Open→Closed shows "Open" (last different from starting Closed)
  - Example: Open→Closed→Open shows "Closed" (last different from starting Open)
  - Example: Closed→Open→Closed→Inop shows "Inop" (last different from starting Closed)
  - Simple, clear visualization without split bars
  - Applies to binary_sensor, switch, light, and input_boolean domains

### Changed
- "Last different state" algorithm for binary entities replaces multi-state tracking
- Continuous sensors (temperature, humidity, etc.) use simple last-value sampling
- Binary entity detection based on domain: binary_sensor, switch, light, or input_boolean
- **Inline Layout Space Optimization**: Reduced fixed width allocations to maximize graph display
  - Entity name section: 120px to 100px (17% reduction)
  - Current value section: 60px to 50px (17% reduction)
  - Results in approximately 8% more space for waterfall charts
  - Long entity names gracefully truncate with text-overflow: ellipsis
- **Customizable Spacing via card-mod**: Users can adjust horizontal spacing to suit their needs
  - Override entity name width to prevent truncation or save space
  - Override current value width to accommodate longer values or save space
  - See documentation for card-mod syntax examples

### Fixed
- **Issue #65**: Brief state changes now visible for binary entities using "last different state" algorithm
- Data loss when multiple state changes occur within single interval

### Technical Details
- Beta version available as `waterfall-history-card-beta`
- Binary entity detection: checks domain (binary_sensor, switch, light, or input_boolean)
- Last different state: shows last state that differs from interval's starting state
- Works with custom state labels (state_on/state_off can be any text)
- Simpler implementation: no split bars, no IntervalState tracking, no duration calculations
- Backwards compatible: Non-binary entities render identically to v4.0
- Build command: `npm run build:beta`

## [4.0.0] - 2025-12-04

### Added
- **Visual Configuration Editor**: Comprehensive UI editor for configuring card and per-entity settings through Home Assistant's interface
  - Basic settings: title, time window, intervals, bar height, decimal places
  - Display options: icons, labels, current values, min/max, compact mode, inline layout, gradient mode
  - Binary state configuration: colors and labels for on/off states
  - Unknown/unavailable state configuration: colors and labels for error states
  - Global thresholds: define color thresholds for numeric sensors
  - Per-entity configuration: override any global setting for individual entities
  - Entity threshold configuration: define custom thresholds per entity

### Changed
- **TypeScript Build System**: Migrated from single-file JavaScript to TypeScript with Rollup
  - Improved code organization with separate files for types, constants, editor, and main card
  - Modern development tooling with TypeScript compiler and type checking
  - Minified production builds for better performance
  - Source maps for easier debugging

### Fixed
- Min/max label centering issue - labels now properly center below charts

### Technical Details
- Element name: `waterfall-history-card` (unchanged)
- Editor element: `waterfall-history-card-editor`
- Build process: TypeScript → Rollup → minified JavaScript
- Source files in `src/` directory
- Built files in `dist/` directory, copied to root for HACS compatibility

### Backwards Compatibility
- 100% backwards compatible with v3.3
- All YAML configurations work without modification
- Visual editor is optional - YAML configuration still fully supported

---

## [3.3.0] - 2025-12-03

### Added
- **Locale-Aware Time Formatting**: Time labels now automatically respect Home Assistant profile locale settings
  - Uses browser's `Intl.DateTimeFormat` API for automatic locale detection
  - Displays 12-hour format (e.g., "3:00 PM - 6:00 PM") for US English users
  - Displays 24-hour format (e.g., "15:00 - 18:00") for European and other locales
  - Falls back to browser locale if Home Assistant locale not available
  - No configuration needed - fully automatic based on user profile

### Fixed
- Issue #63: Time labels now respect locale settings instead of always using 24-hour format (Thanks @uSpike)

### Technical Details
- Locale resolution chain: `hass.locale.language` → `hass.language` → browser default
- Uses `Intl.DateTimeFormat` with options `{ hour: 'numeric', minute: '2-digit' }`
- Only applies to time ranges ≤24 hours (longer ranges use relative time)

### Backwards Compatibility
- 100% backwards compatible with v3.2
- Time formatting is fully automatic with no configuration required
- No breaking changes

---

## [3.2.0] - 2025-12-03

### Added
- **Unknown and Unavailable State Handling**: Dedicated support for entities in "unknown" or "unavailable" states
- Configurable colors for unknown states (`color_unknown`, default: orange)
- Configurable colors for unavailable states (`color_unavailable`, default: gray)
- Configurable labels for unknown states (`state_unknown`, default: "Unknown")
- Configurable labels for unavailable states (`state_unavailable`, default: "INOP")
- Per-entity override support for all unknown/unavailable configuration options

### Fixed
- Issue #62: Proper rendering of entities when they enter unknown or unavailable states
- Min/Max calculations now exclude unknown and unavailable states
- Improved forward/backward fill logic to prevent incorrect state propagation from unavailable/unknown states

### Technical Details
- Special sentinel values for internal state tracking (-999 for unknown, -998 for unavailable)
- Forward fill propagates all states including unavailable/unknown until next actual state change
- Backward fill excludes unavailable/unknown states to prevent improper historical data filling
- Unknown/unavailable states display with distinct colors and labels for better visibility

### Backwards Compatibility
- 100% backwards compatible with v3.1
- All new configuration options have sensible defaults
- Existing cards are unaffected and will use default unknown/unavailable handling
- No breaking changes

---

## [3.1.0] - 2025-01-27

### Added
- **Inline Layout Mode**: New `inline_layout` configuration option displays entity name, graph, and current value on a single line for more compact cards
- Per-entity `inline_layout` override support
- Compact mode styling for inline layout

### Technical Details
- Inline layout uses flexbox with proper vertical alignment
- Time range labels are automatically hidden in inline mode for cleaner appearance
- Text and icons vertically centered with graph using line-height matching
- Supports all existing configuration options (icons, colors, thresholds, etc.)

### Backwards Compatibility
- 100% backwards compatible with v3.0
- Defaults to `false`, so existing cards are unaffected
- No breaking changes

---

## [3.0.0] - 2024

### Added
- Built on LitElement for performance and Home Assistant standards compliance
- Binary state label customization (`state_on`, `state_off`)
- Intelligent rendering: only updates when tracked entities change
- Significant performance improvements (95%+ reduction in re-renders)

### Changed
- Binary entities now display "On"/"Off" by default instead of "0"/"1"
- Migrated from vanilla HTMLElement to LitElement

### Fixed
- Code quality issues (redundant checks, array mutation)

### Backwards Compatibility
- 100% backwards compatible with v2.x configurations
- All existing configurations work without modifications

---

## [2.2.0]

### Added
- Binary sensor color customization (`color_on`, `color_off`, `binary_colors`)
- Per-entity binary color overrides
- Improved binary value detection

---

## [2.0.0]

### Added
- Multi-entity support
- Per-entity configuration overrides

### Breaking Changes
- Changed from single `entity` to `entities` array
- See README for migration guide

---

## [1.x]

- Single entity per card
- Basic waterfall visualization
