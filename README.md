# JumperBench

**Universal, vendor-neutral interactive wiring workbench & MCP App for AI agents and makers.**

Instead of AI agents hand-coding fragile SVG coordinates for breadboard/module hookup guides, the agent sends a compact declarative JSON spec (`boards`, edge `pins`, `wires`)—and JumperBench turns it into a full **hybrid AI + Human interactive electronics workbench**:

- **Zero-Coordinate Auto Layout & Direct-Contact Orthogonal Routing:** Auto-sized module cards, barycenter placement, non-overlapping parallel wire tracks, and direct-from-contact pin fan-out (zero mid-air wire splits).
- **Boxless Discrete Electronic Parts & Power Sources:** Boxes are reserved for boards/modules (`mcu`, `sensor`, `display`, `rail`, `psu`), while discrete parts render directly on the grid as crisp electronic symbols (`resistor` with automatic 4-band EIA color stripes, `led`, `capacitor`, `diode`, `transistor`, `mosfet`, `button`, `buzzer`, `potentiometer`, `battery`, `regulator`). Standard parts even auto-populate their pins when omitted by an AI!
- **One-Click Electronics & Dupont Color Presets:** 13 semantic signal presets (`5v` Red, `3v3` Orange, `gnd` Black, Qwiic `sda`/`scl`, SPI, UART, ADC, GPIO) + exact 10-color Dupont jumper ribbon swatches + custom hex picker.
- **Full Hybrid Human + AI Editing (0 AI Tokens for Manual Tweaks):**
  - Drag any board or component with live orthogonal re-routing (`Lock` / `Reset Layout`)
  - Click pin hole → click pin hole to wire manually; right-click any wire to **`✓ Mark as Wired`**, recolor, or **`✂ Break Wire`** (`Shift + Click` for instant `✓`, `Ctrl+Z` / `Ctrl+Y` Undo/Redo)
  - Inline editable bench title, board editor (`✎` / `⇄ Flip Left/Right`), and right-click pin editor (relabel pins & change electrical category with live safety re-checks!)
  - **`+ Add Part`** catalog for batteries, power supplies, resistors, LEDs, capacitors, diodes, transistors, MCUs, or custom modules + **Import / Export JSON** & **SVG Export**
  - **Multi-Tab Sheet Bar** (KiCad / Google Sheets style 30px bottom bar): click `+` for a blank bench, double-click to rename, right-click to Duplicate or Close — each tab keeps its own independent circuit, checklist, wire colors, board positions, zoom/pan, and `Ctrl+Z` undo history (persisted automatically in `localStorage`)
- **3 Lightweight Focus Lenses + Auto BOM:**
  - **`Workbench`** (default all-in-one editing & wiring)
  - **`▶ Build`** (step-by-step 1-wire-at-a-time guided mode starting with `Power First`, press `Space` to check off & advance)
  - **`⚡ Trace`** (click any pin or wire to highlight its full connected electrical net & series path for debugging & multimeter continuity checks)
  - **`Parts & Wires` tab** in the sidebar auto-counts jumper wires by Dupont color + all components needed.
- **Automatic Power & Safety Guardrails:** Detects `VCC → GND` shorts, `5V → 3.3V` mismatches, missing common ground, UART `TX→TX`, I2C `SDA→SCL`, wired unused pins, LEDs missing a current-limiting resistor, and reversed polarity on polarized parts.

---

## Architecture (Clean Modular Workspaces)

```text
jumperbench/
├── packages/
│   ├── core/    # Pure TypeScript (zero DOM/Node deps): schema, components, glyphs, pure circuitActions, safety rules, net tracer, layout, router, SVG & Markdown renderers
│   ├── ui/      # Preact + Vite single-file interactive workbench (`dist/index.html`) + unified MCP App / Live / Standalone bridge
│   └── server/  # Vendor-neutral MCP Apps server (stdio + Streamable HTTP), CLI, persistent store, HTML builder, live SSE server
└── examples/
    ├── esp32-gy521-tft.json
    └── arduino-battery-led-driver.json
```

### Extending JumperBench
JumperBench exposes open Map-based registries in `@jumperbench/core` — see **[Adding Custom Boards & Components](./docs/custom-boards-and-parts.md)** and **[CONTRIBUTING.md](./CONTRIBUTING.md)** for copy-paste recipes:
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
| `get_jumperbench_reference` | Model | Compact reference of the AI agent workflow, semantic/Dupont color presets, built-in electronic component kinds, and saved `My Library` parts |
| `save_diagram_state` | App-only *(0 LLM tokens)* | Persists checked-off wires, desk jumper colors, dragged positions, and manual circuit edits |
| `save_user_library` | App-only *(0 LLM tokens)* | Persists user-saved custom boards and parts in `My Library` across diagrams |

---

## Author & License

Created by **[Avaxerrr](https://github.com/Avaxerrr)** — Version `0.1.0` — Licensed under the [MIT License](./LICENSE).
