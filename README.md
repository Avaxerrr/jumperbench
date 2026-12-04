<p align="left">
  <img src="./assets/logo.svg" alt="JumperBench Logo" width="56" height="56" />
</p>

# JumperBench

**Universal, vendor-neutral interactive wiring workbench & MCP App for AI agents and makers.**

Instead of AI agents hand-coding fragile SVG coordinates for breadboard/module hookup guides, the agent sends a compact declarative JSON spec (`boards`, edge `pins`, `wires`)—and JumperBench turns it into a full **hybrid AI + Human interactive electronics workbench**:

- **Zero-Coordinate Auto Layout & Direct-Contact Orthogonal Routing:** Auto-sized module cards, barycenter placement, non-overlapping parallel wire tracks, and direct-from-contact pin fan-out (zero mid-air wire splits).
- **Manufacturer Board Database (15 Built-In Templates) & 1-Line Hydration:** Drop accurate MCUs (`ESP32-S3 DevKitC-1`, `ESP32-C3 SuperMini`, `Seeed XIAO ESP32C3/S3`, `Arduino Uno R3`, `Arduino Nano V3`, `Raspberry Pi Pico`, `ESP32 DevKit V1`) and popular modules (`GY-521 MPU-6050`, `SSD1306 OLED`, `ST7789 TFT`, `BME280`, `HC-SR04`, `L298N Motor Driver`, `1-Ch 5V Relay`) with a single `"template": "espressif/esp32-s3-devkitc-1-n16r8"` line, automatic alias resolution, and searchable interactive pinout sheets (`ⓘ`).
- **Boxless Discrete Electronic Parts & Self-Contained Guides:** Discrete parts render directly on the grid as crisp electronic symbols (`resistor` with live 4-band EIA color stripes, `led`, `capacitor`, `diode`, `transistor`, `mosfet`, `button`, `buzzer`, `potentiometer`, `battery`, `regulator`) with typed electrical properties (`resistanceOhms`, `forwardVoltageV`, `ratedVoltageV`, `vgsThresholdV`, `outputVoltageV`) and clickable `ⓘ` guides (including a live 4-band resistor color decoder & LED resistor calculator).
- **Full Hybrid Human + AI Editing (0 AI Tokens for Manual Tweaks):**
  - **Instant Searchable Right-Click Quick-Add:** Right-click empty canvas to search and drop any MCU, sensor, discrete part, or saved `My Library` item directly at your cursor (`↑`/`↓` + `Enter`, or `Shift+A` for the full catalog)
  - Drag any board or component with live orthogonal re-routing (`Lock` / `Reset Layout`); click pin hole → click pin hole to wire manually; `Ctrl+Right-Drag` wire knife; `Alt+Click` instant snip; `Shift+Click` mark wired ✓
  - Inline editable bench title, board/electrical property editor (`✎`), and right-click pin editor. Physical catalog parts have fixed pinouts; only custom logical boards offer layout mirroring. Polarized two-terminal parts offer an orientation swap that moves the terminals and body markings while preserving terminal IDs and attached wires.
  - **Multi-Tab Sheet Bar** (KiCad / Google Sheets style 30px bottom bar): independent circuits, checklists, colors, board positions, zoom/pan, and `Ctrl+Z` undo history per tab (persisted automatically in `localStorage`)
- **4 Focus Lenses + Auto BOM:**
  - **`Workbench`** — full editing, wiring, and layout
  - **`▶ Build`** — step-by-step 1-wire-at-a-time guided mode (`Power First`, press `Space` to check off & advance)
  - **`⚡ Trace`** — static electrical net & continuity path tracer (power OFF)
  - **`✦ Simulate`** — live DC nodal simulation workbench with `Power ON/OFF`, live bench current meter (`mA`), animated directional current flow pulses, hover `V`/`mA` probes, glowing/burnt LEDs, clickable buttons/switches, potentiometer sliders, and clickable MCU GPIO `HIGH`/`LOW` toggles
  - **`Parts & Wires` tab** auto-counts jumper wires by Dupont color + all components needed.
- **Real Electrical Safety Guardrails:** Detects `VCC → GND` shorts, `5V → 3.3V` mismatches, missing common ground, UART/I2C swaps, wired unused pins, LED overcurrent / missing current-limiting resistor, capacitor overvoltage & reverse polarity, MOSFET gate threshold (`Vgs(th)`) vs. logic level mismatches, and revision-specific strapping / input-only / ADC2 pin warnings.

---

## Architecture (Clean Modular Workspaces)

Product planning: [Beginner-focused product direction and implementation roadmap](docs/product-direction-and-roadmap.md) describes the intended AI collaboration, optional code view, real-device feedback, firmware upload and guided hardware testing. Planned features are distinguished from current capabilities.

```text
jumperbench/
├── packages/
│   ├── core/    # Pure TypeScript (zero DOM/Node deps): schema, modular board database (`database/`), components, glyphs, silhouettes, DC nodal simulator, safety rules, net tracer, layout, router, SVG & Markdown renderers
│   ├── ui/      # Preact + Vite single-file interactive workbench (`dist/index.html`) + unified MCP App / Live / Standalone bridge
│   └── server/  # Vendor-neutral MCP Apps server (stdio + Streamable HTTP), CLI, persistent store, HTML builder, live SSE server
└── examples/
    ├── esp32-gy521-tft.json
    └── arduino-battery-led-driver.json
```

### Extending JumperBench
JumperBench exposes open Map-based registries in `@jumperbench/core` — see **[Adding Custom Boards & Components](./docs/custom-boards-and-parts.md)** and **[CONTRIBUTING.md](./CONTRIBUTING.md)** for copy-paste recipes:
- **Add a built-in manufacturer board / module:** Add a typed record to `packages/core/src/database/mcus.ts` or `modules.ts` (automatically wired into templates, pinout sheets, safety checks, Quick-Add search, and MCP `get_jumperbench_reference`).
- **Add a physical board silhouette:** Call `registerBoardSilhouette()` in `packages/core/src/silhouettes/`.
- **Add an electronic component / glyph:** Call `registerComponent()` in `packages/core/src/components.ts`.
- **Add a safety check:** Call `registerSafetyRule()` in `packages/core/src/safety.ts`.
- **Add color presets / standards:** Add entries to `packages/core/src/presets.ts`.

### Documentation
- [Adding Custom Boards & Components (AI, Manual UI & Code)](./docs/custom-boards-and-parts.md)
- [Wiring Spec & MCP Reference](./docs/spec-reference.md)
- [Contributing Guide & Extensibility Recipes](./CONTRIBUTING.md)

---

## Quick Start

```bash
npm install
npm run build
npm test
```

### CLI Usage

```bash
# Run a live-reloading local browser workbench while editing JSON
node packages/server/dist/cli.js serve examples/arduino-battery-led-driver.json --watch

# Render a self-contained offline HTML viewer
node packages/server/dist/cli.js render examples/esp32-gy521-tft.json -o diagram.html

# Render a standalone dark-mode SVG
node packages/server/dist/cli.js render examples/esp32-gy521-tft.json -o diagram.svg --theme dark

# Validate schema and run electronics safety guardrails
node packages/server/dist/cli.js validate examples/esp32-gy521-tft.json
```

---

## Connecting to Any AI Agent (MCP)

### 1. Local `stdio` MCP (Claude Desktop, Claude Code, Cursor, Antigravity, Codex, Goose)

```json
{
  "mcpServers": {
    "jumperbench": {
      "command": "node",
      "args": [
        "/ABSOLUTE/PATH/TO/jumperbench/packages/server/dist/cli.js",
        "mcp",
        "--data-dir",
        "/ABSOLUTE/PATH/TO/.jumperbench-data"
      ]
    }
  }
}
```

> **Tip for CLI / text-only agents:** Add `--live` (starts a live-reloading local browser URL) or `--html-dir ./diagrams` (auto-saves a standalone `.html` file on every `render_wiring_diagram` call).

### 2. Streamable HTTP MCP (ChatGPT Apps / Remote MCP Hosts)

```bash
node packages/server/dist/cli.js mcp --http --port 3333
# Endpoint: http://127.0.0.1:3333/mcp
```

---

## Exposed MCP Tools (Token-Efficient Surface)

### Optional code inspection and editing

Use the **Code & files icon** beside the new-tab **+** button in the bottom tab bar to open a lightweight source editor next to the canvas. It supports line numbers, search, editor undo, explicit Save / Ctrl+S, and syntax highlighting for Arduino/C/C++, Python, JavaScript/TypeScript and JSON. Markdown opens in a formatted Preview with a Source toggle for editing; other supported text files use plain text. **File → Saved Circuits** opens the saved-circuit manager. The focus filter expands sideways on hover; hovering previews a group and clicking locks the selection. Opening the panel hides the inspector to give the circuit room; the inspector can be reopened independently.

When opening a circuit, an agent can pass the current conversation's absolute local folder as `workspacePath` to `render_wiring_diagram`. JumperBench keeps that association with the saved circuit. It does not infer the conversation folder from the MCP server's working directory. A hosted chat Project is usable only if the host actually exposes its files locally.

For a locally served circuit, explicitly link a source folder:

```bash
jumperbench serve circuit.json --workspace /absolute/path/to/project
```

For a dedicated MCP server, `--workspace /absolute/path/to/project` supplies an explicit default; a render call's `workspacePath` takes precedence. Avoid setting a global default when different chats use different folders.

The editor reads the original files, not a separate code copy. It supports existing UTF-8 text files up to 256 KB, skips hidden/generated folders and symlinks, and excludes common credential filenames and binary types. File creation/deletion, terminal execution, compilation and flashing are outside this feature. Untouched open files refresh from disk every four seconds while the page is visible. Local edits are retained as browser drafts; if the file changes externally, saving the old version is rejected. Copy any edits you need before explicitly discarding a draft and reloading. Circuit undo and source-file undo are separate.

File browsing and saving use the app-only `workspace_files` tool or the companion server's `/api/workspace` endpoint. File content is not added to model context automatically. Reconnect an already-running MCP server after upgrading so it exposes the new tool and `workspacePath` argument.

### Circuit tools

| Tool | Visibility | Purpose |
| :--- | :--- | :--- |
| `render_wiring_diagram` | Model + App (`ui://jumperbench/viewer.html`) | Creates or opens the app. Returns compact model context; UI hydration travels in result `_meta`. Replacing an existing circuit requires its `expectedRevision`. Supports `dryRun` and HTML/SVG export. |
| `read_wiring_diagram` | Model + App, no new panel | Lists diagrams or reads one by `diagramId`; optional `boardIds` narrows component/wire details. Returns the revision needed to edit. |
| `edit_wiring_diagram` | Model + App, no new panel | Applies a patch to an explicit `diagramId` and `expectedRevision`. Rejects stale writes and updates the existing canvas. Returns changes, revision and safety results, not the full circuit/library. |
| `change_diagram_history` | Model + App, no new panel | Shared transaction undo/redo with `diagramId`, `expectedRevision`, `direction` and an idempotent `requestId`. |
| `get_jumperbench_reference` | Model | Compact, `query`-filterable reference of board templates (includes exact pin IDs when `≤ 5` match), semantic/Dupont color presets, built-in discrete components, and saved `My Library` parts |
| `get_diagram_updates` | App-only | Returns snapshots only when a known circuit/view revision changed; no model invocation. |
| `save_diagram_state` | App-only | Saves manual circuit edits with revision checks, plus checklist/colors/layout. Camera and layout changes do not increment the circuit revision. |
| `save_user_library` | App-only | Persists user-saved custom boards and parts in `My Library` across diagrams. |

The server owns each shared circuit and retains up to 40 undo/redo transactions or 512 KB of history per circuit across restarts. Manual and AI circuit edits use the same history. The view polls every 2.5 seconds while visible, pauses when hidden, and refreshes on return. Compact active-tab/selection context helps agents target the correct circuit; agents must still read the current revision before editing.

**Saved Circuits** shows all saved circuits, their last update, part/wire counts, disk usage and history usage. Open, Rename, Export, Clear history and Delete work directly in the app without invoking the model. Closing a tab keeps its saved circuit; deletion requires an explicit confirmation and removes the circuit file and its history. Another open view retains its local canvas after deletion and can save it with a new identity. Old tabs cannot recreate a deleted circuit automatically.

Storage uses a small `state.json` index and one JSON file per circuit in `circuits/`, under the configured data directory. Existing single-file installations migrate automatically. Circuit files are written before the index is atomically replaced; unreferenced circuit versions are cleaned up after successful publication. Older circuits are never deleted automatically. `list_saved_circuits` and `manage_saved_circuit` are app-only tools, keeping management schemas out of model tool lists.

Unconfirmed manual work is kept in browser storage. A stale draft never overwrites a newer shared circuit automatically: the user can keep it in a recovered tab and load the shared version. The UI distinguishes Saving, Saved, Disconnected and Conflict. Imports receive separate identities to avoid replacing an existing shared circuit accidentally.

After upgrading an already-running installation, reconnect the MCP server to refresh its tool schemas and reopen the viewer once to load the updated UI. An edit tool no longer requests another app panel; panel lifetime itself remains controlled by the MCP host. For a stable companion URL, configure `--live-port <port>` in the server launch arguments.

---

## Author & License

Created by **[Avaxerrr](https://github.com/Avaxerrr)** — Version `0.1.0` — Licensed under the [MIT License](./LICENSE).

### UI versions, refresh and reconnect

The status strip shows the loaded UI version and a short build fingerprint. Open it to compare with the server, check for updates, reconnect, or refresh the existing view. UI checks run on opening, returning to the tab and once per minute while visible, without model calls. A rebuilt app resource has a new identity for MCP hosts that cache resources.

Refresh is explicit: it waits for confirmed circuit saves and blocks while source drafts remain unsaved. The live browser reloads its current URL; the MCP app fetches the packaged HTML through an app-only tool and replaces its existing document, without calling render or creating a new circuit. Host support for this document refresh still needs verification in each MCP host. Older running MCP server processes must be restarted once to expose the new app-only update tool.

Circuit sync retries every 2.5 seconds and when returning to the page or coming online. A hung read times out after 10 seconds. Reconnect requests an immediate retry; conflicts retain drafts and require their normal explicit resolution. An offline HTML export identifies its own build but cannot fetch server updates.
