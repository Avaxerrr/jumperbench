<img src="./assets/logo.svg" alt="JumperBench logo" width="56" height="56" />

# JumperBench

An interactive electronics workbench for hobbyists and their AI assistants. Plan circuits together, inspect wiring and code, assemble hardware, and use supported physical boards through the same workspace. Manual interaction works without AI requests.

**[Try the browser demo →](https://avaxerrr.github.io/jumperbench/)** Explore a greenhouse control station with 22 stock parts, climate sensing, servo ventilation and an alarm circuit. No installation needed. [Demo features and limits](docs/browser-demo.md).

![JumperBench workbench showing an Arduino LED and button circuit](assets/screenshots/jumperbench-workbench.jpg)

The screenshot shows the shared interface in the local companion view. MCP hosts embed the same interface; panel controls and available space depend on the host.

## What works today

- **Circuit design:** board/component catalog, physical artwork, pin information, manual wiring, automatic routing, guided assembly and parts lists.
- **AI collaboration:** compact declarative specs, targeted reads/edits, revision checks and shared circuit undo/redo through MCP.
- **Component editing** lets you or your assistant rotate parts, duplicate a wired selection and copy between circuits. The inspector can restore a stock pin layout while keeping connections on the same terminal IDs.
- **3D perfboard and enclosure design** lets you position parts in millimetres, check clearances and review printable models with an AI assistant.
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

## Inspect a board in 3D

Open a circuit and select **3D → Layout**. Set the board size and hole spacing,
then use **Parts** to check each component's dimensions and mounting height.
Use the orthographic top and side views to check alignment, or orbit in
perspective to inspect the assembly. The [browser layout](docs/perfboard-3d.md)
works without Python.

For solid models, follow the [local CAD setup](docs/agent-cad.md#local-setup)
to install the Python 3.12 environment with CadQuery and set
`JUMPERBENCH_CAD_PYTHON` before starting the server. In **CAD → Files**, use
**Share browser layout** to give the agent your placements. Ask it to model
an enclosure with `manage_cad_assembly`, check connector access and publish
a preview. Review the results in **Checks** and **Print** before exporting.

[Printer profiles](docs/cad-manufacturing.md#choose-a-printer-profile) estimate
fit and print behavior while preserving the model's dimensions. Set
`JUMPERBENCH_SLICER` to the optional PrusaSlicer executable for native toolpath
checks. Verify estimated component sizes against your own hardware and confirm
the final scale in your slicer.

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
