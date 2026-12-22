<img src="./assets/logo.svg" alt="JumperBench logo" width="56" height="56" />

# JumperBench

[![CI](https://github.com/Avaxerrr/jumperbench/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Avaxerrr/jumperbench/actions/workflows/ci.yml)
[![GitHub release](https://img.shields.io/github/v/release/Avaxerrr/jumperbench?label=release)](https://github.com/Avaxerrr/jumperbench/releases)

JumperBench is an interactive electronics workbench for hobbyists and their AI assistants. Wire a circuit, arrange components on a perfboard in 3D, and check whether the assembly fits inside a case. You can also inspect code and work with supported physical boards. Manual controls work without AI requests.

**[Try the browser demo →](https://avaxerrr.github.io/jumperbench/)** Explore a greenhouse control station with 22 stock parts, climate sensing, servo ventilation and an alarm circuit. No installation needed. [Demo features and limits](docs/browser-demo.md).

![JumperBench workbench showing an Arduino LED and button circuit](assets/screenshots/jumperbench-workbench.jpg)

**[Run locally](#run-locally)** · **[Try the 3D example](#inspect-a-board-in-3d)** · **[Connect an AI assistant](#connect-an-ai-assistant)** · **[Read the guides](docs/README.md)**

## Inspect a board in 3D

How much room is there above the controller when the lid closes? Open **3D**
to move and rotate parts, measure distances in millimetres and check the
clearance on each side of the board. Your wiring and build progress stay intact.

![Isometric view of the Arduino example on an 80 mm square perfboard with a transparent case and 3.4 mm of clearance above the assembly](assets/screenshots/jumperbench-3d.jpg)

### Try the example

1. [Run the Arduino LED and button circuit locally](#run-locally) and open **3D → Layout**.
2. In **Board → Load layout**, select [`docs/examples/uno-layout.json`](docs/examples/uno-layout.json) from the checkout.
3. Open **Enclosure**. The example leaves **3.4 mm** above the assembly. Change the inside height from **26 mm** to **22 mm** to see which part crosses the lid.

The [browser layout](docs/perfboard-3d.md) works without Python. Use **Export GLB**
to continue in Blender. The example uses an estimated controller shape and
excludes the external USB cable. Measure your hardware and allow room for
connectors, wires and solder before committing to a case size.

### Design a printable enclosure with an AI assistant

[Connect an AI assistant](#connect-an-ai-assistant) and follow the
[local CAD setup](docs/agent-cad.md#local-setup) to enable solid modeling
with CadQuery. In **3D → CAD → Files**, **Share browser layout** replaces
the shared layout with your current placements. Your assistant can then
use `manage_cad_assembly` to work from those dimensions.

> Design a two-piece case around this board. Flag any dimensions you still
> need from me, check access to the USB port and show me a preview with the lid off.

Review the solids in **Model**, inspect warnings in **Checks** and use
**Print** to review layers and [printer settings](docs/cad-manufacturing.md#choose-a-printer-profile).
Download eligible parts as STEP, STL or 3MF from **Files**. Printer profiles
estimate fit and print behavior while keeping the model dimensions unchanged.
For native toolpath checks, [configure PrusaSlicer](docs/cad-manufacturing.md)
with `JUMPERBENCH_SLICER`. Verify scale and tolerances in your slicer before printing.

## What works today

- **Circuit design:** board/component catalog, physical artwork, pin information, manual wiring, automatic routing, guided assembly and parts lists.
- **Component catalog** with 252 entries, including [brushless motors and power distribution](docs/motors-power.md), [flight controllers and ESCs](docs/flight-parts.md), [starter-kit parts](docs/kit-essentials.md) and [ICs and displays](docs/kit-ics.md). Double-click a part to place it, or select it to edit its name and value before adding it.
- **AI collaboration:** compact declarative specs, targeted reads/edits, revision checks and shared circuit undo/redo through MCP.
- **Component editing** lets you or your assistant rotate parts, duplicate a wired selection and copy between circuits. The inspector can restore a stock pin layout while keeping connections on the same terminal IDs.
- **Layout choices:** hover over the grid icon (**Arrange parts**) in the canvas toolbar for a grid/box, horizontal row, vertical column or connected auto-layout. Click or use the keyboard to open it too. Arrangement moves all parts and reroutes attached wires without changing pin assignments. The result is fitted into view automatically.
- **Canvas organization:** named groups, component/group connection views, scoped arrangement, contextual disconnect actions and a wire-cutting tool with previews and undo.
- **Code and files:** optional linked-folder browser, lightweight syntax-highlighted editor and formatted Markdown preview. Use the code icon beside the bottom new-tab button.
- **Persistence:** automatic shared circuit saves, browser draft recovery and **File → Saved Circuits** for opening, exporting and removing saved circuits.
- **Circuit checks:** wiring warnings, static continuity tracing and simplified DC simulation. Simulated results are separate from physical observations.
- **Physical ESP32-S3:** board connection, serial observation, JB stock project controls, explicit MicroPython execution, reviewed firmware installation and project-folder backup/restore.

Physical backup/restore, JB stock installation, identity detection and read-only status polling have been verified on ESP32-S3 boards. GPIO/rules with an attached circuit and MicroPython execution still need physical acceptance runs. General user-project compilation, CPU emulation, automatic module/wiring discovery and live hardware readings on the canvas are not provided.

## Run locally

Requires Node.js 20+ and npm 10+.

For a packaged installation, see [Install and update JumperBench](docs/software-updates.md).
For local development, build the checkout with these commands.

```bash
npm install
npm run build
node packages/server/dist/cli.js serve examples/simple-uno-led-button.json --port 4173 --watch
```

Open the printed URL. Add `--workspace /absolute/path/to/project` to expose project files. Firmware operations additionally require Python and a one-time private tool installation; installing bundled images does not require a C++ compiler.

For release checks, click the **JumperBench version** beside the GitHub link in the right sidebar. The [update guide](docs/software-updates.md#check-and-install) covers daily checks, managed installs and rollback.

## Connect an AI assistant

Use this configuration for hosts supporting local stdio MCP servers. Replace the paths with absolute paths on your computer; host configuration formats may differ.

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

An MCP Apps-capable host can display the interactive workbench. For text-only hosts, add `--live` for a companion URL; `--live-port <port>` fixes its port. Use `render_wiring_diagram` to open a circuit, then read and edit it without requesting another panel. The host controls panel lifetime.

For Streamable HTTP:

```bash
node packages/server/dist/cli.js mcp --http --port 3333
# Local endpoint: http://127.0.0.1:3333/mcp
```

Pass the conversation's local project folder as `workspacePath` when rendering. JumperBench does not infer a chat's folder. Restart existing MCP processes after upgrading to load changed tools, then refresh the app view.

## Use a physical board

Open **Connect board** or **File → Board…**. Recognized JB stock exposes configurable inputs, outputs and saved rules. Unknown firmware supports serial observation and an explicit MicroPython check. Connecting does not automatically install firmware or start outputs.

Open **Device settings…** for JB stock, official MicroPython images, custom merged firmware or restoring a saved backup. Backup first is enabled by default; flash writes require review. **Saved backups & history** shows storage and operation records. AI can request bounded runtime observations and read-only history through MCP.

See [firmware environments and projects](docs/firmware-environments-and-projects.md) and [flashing, backups and recovery](docs/firmware-flashing-and-backups.md).

## Documentation

- [Documentation index](docs/README.md)
- [3D layout, measurements and Blender export](docs/perfboard-3d.md)
- [Agent CAD](docs/agent-cad.md) · [Component references](docs/cad-references.md) · [Mechanical modeling](docs/cad-modeling.md)
- [Printer profiles, layer review and optional PrusaSlicer setup](docs/cad-manufacturing.md)
- [Installation and software updates](docs/software-updates.md)
- [Canvas controls and shortcuts](docs/canvas-controls.md)
- [Connections and canvas groups](docs/canvas-connections-and-groups.md)
- [MCP token efficiency and measured overhead](docs/token-efficiency.md)
- [Workspace, files, persistence and MCP collaboration](docs/workspace-and-collaboration.md)
- [Wiring spec and MCP reference](docs/spec-reference.md)
- [Adding components and starter files](docs/custom-boards-and-parts.md)
- [Component catalog coverage and support limits](docs/component-catalog.md)
- [Contributing and development](CONTRIBUTING.md)

## Development

Three npm packages separate the circuit engine (`core`), Preact workbench (`ui`) and MCP/local services (`server`).

```bash
npm run typecheck
npm test
npm run build
```

## Author and license

Created by [Avaxerrr](https://github.com/Avaxerrr) · [Release notes](CHANGELOG.md) · [MIT License](LICENSE).

Bundled firmware includes third-party software. Preserve the [firmware notices and accompanying licenses](packages/server/firmware/NOTICE.md).
