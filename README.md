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
  - Inline editable bench title, board/electrical property editor (`✎` / `⇄ Flip Left/Right`), and right-click pin editor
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

| Tool | Visibility | Purpose |
| :--- | :--- | :--- |
| `render_wiring_diagram` | Model + App (`ui://jumperbench/viewer.html`) | Creates or replaces an interactive diagram inline in MCP App hosts + returns Markdown table & safety guardrails (supports `dryRun: true` and optional HTML/SVG export) |
| `edit_wiring_diagram` | Model + App (`ui://jumperbench/viewer.html`) | Token-efficient incremental patch tool (`addBoards`, `updateBoards`, `removeBoards`, `addWires`, `removeWires` by ID or `{ from, to }` pin pair) for fast multi-turn iteration without resending the full spec |
| `get_jumperbench_reference` | Model | Compact, `query`-filterable reference of board templates (includes exact pin IDs when `≤ 5` match), semantic/Dupont color presets, built-in discrete components, and saved `My Library` parts |
| `save_diagram_state` | App-only *(0 LLM tokens)* | Persists checked-off wires, desk jumper colors, dragged positions, and manual circuit edits |
| `save_user_library` | App-only *(0 LLM tokens)* | Persists user-saved custom boards and parts in `My Library` across diagrams |

---

## Author & License

Created by **[Avaxerrr](https://github.com/Avaxerrr)** — Version `0.1.0` — Licensed under the [MIT License](./LICENSE).
