# Changelog

Application release versions are separate from circuit schemas, saved-data
formats and device firmware. An unreleased entry describes a prepared release
batch; it does not mean packages or a Git tag have been published.

## [0.5.1] - 2026-12-22

Click the **JumperBench version** at the bottom of the right sidebar to open
**Software updates**.

- Choose **View on GitHub** to read the full release and see its downloads
  without starting an installation. Before your first check, **GitHub releases**
  opens the release list. Some AI hosts restrict external links.
- Revisit **Release notes** while a restart is pending or after updating.
  Headings, lists and commands stay formatted in the viewer.

To upgrade a managed installation, choose **Check for updates**, **Install
update** and **Confirm install**. Save your work and restart the server. In
Codex Desktop, fully quit and reopen Codex. The new link appears once v0.5.1
is running. No circuit migration is required. See the
[update guide](docs/software-updates.md#check-and-install) for details.

## [0.5.0] - 2026-12-22

Open JumperBench directly from a terminal or a Windows shortcut, configure
parts before placing them and pick up the same circuit with an AI assistant.

### Open the workbench yourself

- Run `jumperbench open` to work in your browser without an AI host.
  On Windows, run `jumperbench shortcut` once to add a desktop shortcut.
  Use the same [data directory](docs/standalone.md) as your MCP host
  to share saved circuits and your component library.
- Take the optional first-run tour, see **What's new** or start working
  immediately. Click **?** beside the zoom controls to reopen either
  [walkthrough](docs/canvas-controls.md). Guides leave your circuit untouched.

### Choose a part and configure it

- Browse 217 catalog cards covering the same 252 presets. Choose a color
  for an LED, a resistor value or a motor KV rating before placing it.
  Search still finds individual variants, including manufacturer models.
- Change a placed part from **Catalog preset** in the inspector or through
  an AI edit. Review the stock settings before applying. JumperBench blocks
  a change that would disconnect a wire.
- Quick Add remembers configured parts. Searching My Library now shows
  matching saved parts. Existing circuits retain their original template
  IDs and terminal layouts.

### Fixes and diagnostics

- Duplicate and paste now find clear space for the entire selection,
  including rotated boards and components copied by an AI assistant.
- Software updates show formatted release notes, which version is running
  and how to start the staged version. Save your work before restarting.
- `jumperbench doctor` checks the optional CAD engine by building a test
  solid. Basic wiring and 3D layout still work without Python.

### Install or upgrade

- [Install the attached npm package](docs/software-updates.md) to register
  both `jumperbench open` and `jb`. A managed v0.4.0 installation can
  update from the version button in the right sidebar. Restart the MCP
  server after installing. The in-app update keeps your original launcher,
  so use `jumperbench open` until you install the new npm package for `jb`.
- No circuit conversion or firmware update is required. For MCP clients,
  broad catalog results now group related IDs under `variants`. Query a
  specific preset for its pins, properties and manufacturer information.
  See the [catalog guide](docs/component-catalog.md).

## [0.4.0] - 2026-12-22

You can now take a wiring diagram into 3D and check how the parts will fit
before you print a case. For example, place a barrel jack near the edge of a
perfboard and check how much space remains between the jack and the case wall.

### From perfboard to enclosure

- Start with an isometric [3D view](docs/perfboard-3d.md) or switch to
  perspective. Adjust
  component dimensions and mounting heights, then check clearances.
- Work with an AI assistant to build an enclosure around the board. Import
  STEP or closed STL references, check connector access and export STEP, STL
  or 3MF. See the [solid modeling guide](docs/agent-cad.md).
- Save printer profiles to compare fit and layer estimates. Exports keep
  the dimensions you designed. Physical fit still depends on your printer,
  material and slicer settings.

### Parts and wiring

- The catalog grows by 62 entries to 252. New parts include brushless motors,
  flight controllers, ESCs, barrel jacks, four-lead RGB LEDs, ICs and displays.
  Double-click a part in Add Part or My Library to place it immediately.
- Agents can rotate and duplicate existing parts or copy a selection between
  circuits with its internal wires. You can undo those edits on the canvas.
- If a stock part has pins in unexpected places, check the inspector.
  You or your agent can restore a compatible stock layout and keep intentional
  custom packages.

### Installation and updates

- Existing circuits open without migration. The browser supports 3D layout
  without Python. Solid modeling requires the local server and optional Python
  dependencies. PrusaSlicer is optional for native toolpath checks.
- For a new managed installation, use the attached `jumperbench-0.4.0.tgz`.
  The ZIP is for the updater. Git checkouts stay on the source workflow unless
  you [switch to the managed launcher](docs/software-updates.md).
- Click the version in the right sidebar to check for updates. After you
  confirm an update, the launcher verifies and stages it. Restart JumperBench
  in your MCP host to use the new version. You can roll back if needed.

### Fixes and compatibility

- If a component is deleted, JumperBench keeps its replacement model for
  recovery and blocks generation until you repair the link. CAD backups
  survive circuit renames when board dimensions match. Changing mounting
  height clears stale measurements.
- MCP searches include effective terminals and source links. CAD replies
  summarize changes and validation by default. Scripts that need the original
  response, including binary transfers, can request `detail: "full"`.
- Older drawings keep their geometry. To override stock pin positions
  deliberately, pass `allowCustomGeometry: true`. Unsupported MCP editing
  fields now return errors.

## [0.3.0] - Unreleased

### Added

- Duplicate components or copy, cut and paste selections across circuit tabs.
  Copies keep the wires between selected components.
- Rotate a selection in 90° steps while keeping wires on the same terminals.
- Quick Add remembers the last eight distinct parts placed and lets you pin
  favorites in the current browser.
- Right-click a pin to trace all its connections or inspect individual paths.

### Compatibility

- Existing circuits open without migration. The optional board `rotation`
  field defaults to zero. Older viewers that ignore it show the original
  orientation.

## [0.2.1] - Unreleased

### Fixed

- ESP32-S3 GPIO17 and GPIO18 now retain their UART aliases without assuming a
  firmware direction. An unassigned GPIO gets an informational note. Known
  TX-to-TX and RX-to-RX connections still warn. Wiring notes can be reopened.
- UART assignments survive label edits, catalog-based pin edits, save and
  reload, JSON export, and undo and redo. Use Edit terminal or the optional
  per-board `uartRoles` map to set the direction.
- Wire previews, pin deletion and wiring edits resolve aliases consistently.
  Adding the same connection under another name no longer duplicates it.
- Removing a wire, pin or board preserves the IDs of surviving wires, even
  when imported IDs repeat or collide with generated ones. Disconnect and
  cut actions use the same unique IDs as the viewer.

### Compatibility

Existing circuits need no migration. Explicit pin roles remain in effect.
Use a 0.2.1 or newer viewer to retain `uartRoles` when editing. Circuit,
storage and firmware versions are unchanged.

## [0.2.0] - Unreleased

### Added

- Stateful CC/CV charging and external-FET protection, configured USB-PD/PoE
  sources, source handover and ordered power rails with timed diagnostics.
- Executable behavior programs for supplied GPIO, reads, control flow, operating
  modes and typed device commands; saved programs and runtime state appear in
  scenario reports. These programs do not emulate compiled firmware binaries.
- Supply-following signal domains and net-level voltage checks; remaining
  semiconductor, relay and motion-device DC transfer/timing models.

- Expanded exact-assembly power profiles across MCU carriers, Linux-board headers,
  sensors, interfaces and drivers, with sourced operating scenarios and explicit
  unknown assembly/auxiliary loads. Board inventories distinguish software model
  scope from the measurements required on actual hardware.
- Declarative directional input paths, nominal source selectors, mutually exclusive
  supply methods and explicit host USB fixtures; optional unknown converter capacity
  and bounded linear dropout tracking. Parallel known/unknown loads can share a rail.

- Composed board power systems retaining own consumption, regulator outputs and
  supplied GPIO; conserved legacy supply accounting with explicit estimate labels.
- Configurable wire resistance/copper geometry; battery SOC/OCV, startup envelopes,
  efficiency curves, first-order thermal scenarios and analytical CCM buck ripple.
- Cancellable scenario analysis, source-energy plots and recorded-measurement
  comparison with reproducible reports and explicit synthetic/measurement evidence.
- Catalog power-support labels, filters and a generated 190-entry coverage inventory,
  including configured buck/boost/SOC starters and source-linked converter profiles.
- Shared electrical power profiles for stock instances, custom boards and My
  Library: explicit supply/return contacts, operating modes, current/resistance/
  power loads, converter efficiency and evidence. A configured DC reference bench
  and exportable power-analysis report support inspection and reproduction.
- Source-linked MCU/SBC header profiles, u-blox GNSS parts and common sensor,
  display, storage, bus, radio, driver and power assemblies. The prepared catalog
  now has 190 selectable entries across 33 families, with per-part support limits.
- Exact TDK InvenSense ICM-42688-P LGA-14 wiring reference, with independent
  supplies, reserved-pad requirements, shared bus functions and a 3.3V I/O profile.
- Static contact/input, RGB LED, bridge/load-cell and winding models; 400/830-point
  breadboards with interior sockets and explicit rail splits; connector and manual
  fuse paths; common passive values and a nominal USB supply fixture.

- An ESP32-P4X Function EV profile scoped to the v1.7 schematic, with all 40 J1
  positions, three USB-C power sockets, numbered breakout artwork and conservative
  restrictions for firmware-controlled GPIO voltage domains.

- Exact ESP32-S2-Saola-1M v1.2 (legacy/EOL), ESP8684-DevKitM-1-H4X v1.1
  (ESP32-C2) and ESP32-H2-DevKitM-1-N4S v1.3 profiles, including assembly-specific
  ADC, crystal, USB, UART and GPIO restrictions.

- Three source-verified ESP32 carrier profiles: DevKitC V4 WROOM-32E-N4,
  C3-DevKitM-1-N4X and C6-DevKitC-1-N8 v1.2, with matching connector artwork.

- A website-only greenhouse playground with 22 stock parts, a project guide,
  editable circuits and GitHub Pages deployment gated on successful CI.
  Demo fixtures and onboarding are excluded from the packaged MCP viewer.
- Component-family packages, typed starter examples and registration-based
  integration for artwork, properties, pins, simulation and safety behavior.
- Consistent component icons across catalogs, custom parts, the Inspector and
  Build checklist headings.
- Named canvas groups, membership editing, whole-group movement, scoped
  arrangement and component/group connection views in Workbench and Build.
- Context menus with icons, shortcuts, count badges and arrangement submenus;
  counted component/group disconnect actions with previews and atomic undo.
- An explicit wire-cutting tool, centralized shortcut definitions and consistent
  keyboard ownership across the canvas, dialogs and Build controls.
- Linked project files and editing, shared circuit persistence/history, viewer
  update controls, and supported ESP32-S3 runtime/firmware/backup workflows.
- Reproducible token benchmarks and public documentation of measured efficiency,
  group metadata overhead and validation boundaries.

### Changed

- Stock instances without an explicit stored profile inherit the expanded catalog
  models. Existing terminal identities remain stable; updated totals can expose
  assembly or auxiliary demand that was previously hidden behind a legacy estimate.

- Power Summary separates live source-terminal watts from nominal typical/peak
  planning, checks per-rail current and counts converter demand upstream once.
  Missing ratings, unsupported conditions and non-convergence remain visible;
  generic categories no longer acquire guessed consumption in the new analysis.
- Discovered palette `catalogId` values hydrate the same pins and defaults as
  Add Part, while preserving explicit instance overrides and manufacturer priority.
- Physical copper bonds, socket coordinates and permitted MCU supply inputs are
  declarative capabilities shared by UI, simulation, tracing, safety and exports.
- I2C address metadata no longer requires invented current figures. Unspecified
  current draw remains visible and excluded from budget totals.

- Website and app headers and browser favicons share the canonical JumperBench
  logo. The demo uses the workbench's theme colors and a compact project overview.
- Workflow/color references omit unrelated catalog payloads. Focused references
  retain effective terminal IDs and capabilities; full reads remain available.
- Guided Build navigation follows the same board-oriented order as the checklist.
  Checklist headings locate/select components without changing checked progress.
- A searches components; Shift+A opens the catalog. Right-click opens context
  actions. K selects cutting; release commits a previewed stroke, Esc cancels it.
- Application labels and MCP server/app handshakes derive their release version
  from package metadata. Release preparation synchronizes all workspace packages,
  internal dependency ranges and the npm lockfile.

### Fixed

- Preserved disabled SBC GPIO/USB capabilities under system profiles, modeled
  documented alternate supply methods without false inactive/backfeed states,
  and prevented automatic USB from bypassing wired or disabled external supplies.
- Checked exclusive supply methods through external conductive paths and retained
  voltage-conflict checks when a new wire joins unlike regulated outputs.

- Board pin labels share compact canvas/SVG formatting, retain full header/GPIO
  details on hover, and reserve space for top/bottom contacts. Unused labels stay
  readable; redundant row badges and captions no longer collide with pin text.

- MCU/SBC and module overviews use source-linked approximate PCB colors instead
  of a shared green/blue default, with readable labels on light boards. Bare
  packages and non-PCB assemblies use neutral terminal artwork; appearance
  coverage and unverified legacy/source exceptions are documented separately.

- The part catalog keeps a consistent size and position across categories and
  search results, with a scrollable list and a height that fits the viewport.

- The part catalog wraps category buttons and long component names within the
  modal, with a single-column layout on narrow screens and no horizontal scrolling.

- Supply voltage checks also validate connections from a board header rail to
  a voltage-restricted signal on the same board. Logic-level warnings also cover
  incompatible 1.8V signal ranges.

- MCP wire removal resolves pin aliases and case consistently with wire creation,
  including direction-insensitive endpoint selectors.

- ESP32 GPIO controls respect input-only, reset and reserved terminals; S3 GPIO46
  output and C3 boot/ADC caveats follow current manufacturer documentation.
- Repeated MCU supply headers share their rail; external 3.3V can power the
  simplified MCU model without inventing a 5V output. Power budgets identify
  assumed limits and missing controller-current figures.

- Group selection no longer implicitly selects every component for individual
  editing; dragging a component can move it independently.
- Scoped arrangement includes frame headings and spacing around fixed frames.
- Inspector connection browsing remains visible while a wire is focused, and
  Delete targets the focused wire.
- Cutting and Meter/Trace activation exclude each other. Interrupted cuts and
  concurrent circuit-geometry updates discard pending deletions.
- Dialog focus, Escape handling, native control activation and undo/redo scopes
  no longer interfere with ordinary canvas and Build shortcuts.

### Compatibility

- Circuit schema, saved-data and firmware versions are unchanged by this
  application version bump. Existing circuits without groups/icons retain their
  default behavior; historical component and terminal identities are preserved.
- Alt-click and Ctrl+right-drag no longer disconnect wires. Backspace no longer
  deletes components, and X no longer invokes mixed component flip operations.
  Use K/Delete and the Inspector's explicit orientation controls instead.
- Restart an MCP server after installing the new package, then refresh/reopen its
  viewer to load the updated code and schemas. Use matching client/server builds
  when editing new group/icon metadata.
- Physical-device workflows remain limited to their documented supported boards
  and runtimes; circuit simulation is not firmware emulation or proof of wiring.

## [0.1.0]

Initial development baseline. No publication date is assigned here because the
repository does not record a tagged release date for that baseline.
