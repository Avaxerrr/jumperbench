<img src="./assets/logo.svg" alt="JumperBench logo" width="56" height="56" />

# JumperBench · Interactive wiring diagrams, circuit analysis and 3D design

[![CI](https://github.com/Avaxerrr/jumperbench/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Avaxerrr/jumperbench/actions/workflows/ci.yml)
[![GitHub release](https://img.shields.io/github/v/release/Avaxerrr/jumperbench?label=release)](https://github.com/Avaxerrr/jumperbench/releases)

JumperBench is an open-source electronics workbench for designing, wiring and visualizing circuits. Trace a connection from a battery to an LED, estimate the load on a power rail or see how a perfboard fits inside an enclosure. Work directly in your browser or collaborate with an AI assistant through the Model Context Protocol (MCP).

<p align="center">
  <a href="assets/screenshots/jumperbench-workbench.png"><img src="assets/screenshots/jumperbench-workbench.png" width="47%" alt="Arduino Uno wiring diagram with two LEDs, a push button and the JumperBench parts list"></a>
  <a href="assets/screenshots/jumperbench-3d.jpg"><img src="assets/screenshots/jumperbench-3d.jpg" width="51%" alt="Isometric view of the Arduino example on an 80 mm square perfboard with a transparent case and 3.4 mm of clearance above the assembly"></a>
</p>

**[Try the browser demo](https://avaxerrr.github.io/jumperbench/)** · [Quick start](#open-without-ai) · [First circuit](#build-a-wiring-diagram) · [AI assistance](#connect-an-ai-assistant) · [3D walkthrough](#inspect-a-board-in-3d) · [Guides](docs/README.md)

## Explore the greenhouse circuit

The demo opens a greenhouse controller with 22 parts. Right-click a pin to trace its connections, try the meter or switch to **Build** to follow the wiring one connection at a time.

The demo runs in your browser without installation. It models wiring and basic DC behavior. The sensors, display and servo illustrate connections. The demo doesn't run firmware, generate sensor data or animate the servo. [More about the demo](docs/browser-demo.md)

## Key features

| Task | What you can do |
| --- | --- |
| Draw a wiring diagram | Place parts, connect terminals, group sections and reuse a wired selection across circuits. |
| Check a circuit | Trace a net, use the meter, review wiring warnings and compare estimated loads with configured limits. |
| Assemble a project | Review the parts list and wire counts, then check off connections as you build. |
| Plan a case | Arrange components on perfboard, measure clearances and export a 3D scene to Blender. |
| Work with an AI assistant | Ask for a diagram, a focused edit or a review of a specific connection. Keep editing the same circuit by hand. |

## Open without AI

[Install JumperBench](docs/software-updates.md#choose-an-installation) or [run from source](#run-locally). With the package installed, either command opens the workbench in your browser.

| Full command | Short command |
| --- | --- |
| `jumperbench open` | `jb` |

Keep the terminal open while you work. Press **Ctrl+C** to stop the server. On Windows, run `jumperbench shortcut` once to create a desktop shortcut.

**New to JumperBench?** Choose **Start tour** or go straight to your circuit. Click **?** near the zoom controls to replay the tour or see **What's new** at any time.

**Already have circuits in an AI host?** Use the same `--data-dir` for both launches. **File → Saved Circuits** lists the circuits in that folder. See [standalone setup](docs/standalone.md#share-circuits-with-an-mcp-host).

Click the **JumperBench version** in the right sidebar to check for [software updates](docs/software-updates.md#check-and-install).

## Build a wiring diagram

Try a switched LED in the workbench. No physical hardware is required.

1. Open **Add Part** with **Shift+A**. Add a **9V Battery**, an **SPST toggle switch**, a **1 kΩ resistor** and a **red LED**. Double-click a card for its default part, or click once to choose a preset and select **Add**.
2. Click the terminals in each pair below to make four wires.

   | From | To |
   | --- | --- |
   | Battery **+** | Switch **A** |
   | Switch **B** | Resistor **1** |
   | Resistor **2** | LED **+ (A)** |
   | LED **− (K)** | Battery **−** |

3. Turn **Power** on. In **Inspector → Interactive Controls**, close the switch. With the default red LED settings, the model shows about **6.9 mA**. Open the switch again to see the LED turn off.
4. Right-click a pin and choose **Direct connections** or **Trace entire net**. To follow just one wire, select it from the same menu.

Press **A** for Quick Add, including recent parts and favorites. Select parts to rotate, arrange, duplicate or copy them to another circuit. A copied selection keeps the wires between its parts. [Canvas controls](docs/canvas-controls.md) · [Connections and groups](docs/canvas-connections-and-groups.md)

The local server saves circuits automatically. **File → Saved Circuits → Export** downloads the circuit definition as JSON. For a project with mechanical work, also use **Layout → Board → Save layout** for the browser layout and **CAD → Files → Save backup** for the editable CAD project.

## Find a component

The [component catalog](docs/component-catalog.md) groups **252 stock presets into 217 cards**. Search by part number, manufacturer or use. Choose a generic part when you want to set its properties yourself. For a documented model, match the part number, revision and pinout to your hardware.

- **Starter kits** include [switches, LEDs and connectors](docs/kit-essentials.md) as well as [ICs and displays](docs/kit-ics.md).
- **Controller boards** include the Arduino Uno, Raspberry Pi Pico and [ESP32 variants](docs/esp32-catalog.md).
- **Drone projects** can use [brushless motors](docs/motors-power.md), [flight controllers and electronic speed controllers](docs/flight-parts.md). Try searching for `FPV`.

Use **Catalog preset** in the inspector to switch variants of a placed part. Review the stock settings before applying. JumperBench blocks a change that would disconnect a wire. Save custom parts in **My Library**.

## Circuit analysis and power estimates

Use **Trace** to follow connected terminals and **Meter** to inspect modeled values. **Power Summary** shows the calculated load and flags incomplete data. An unknown load is excluded from the total, so an incomplete estimate can understate demand.

| Power coverage | Stock presets | How to read the result |
| --- | ---: | --- |
| DC modeled | 91 | Calculations use the configured electrical model. |
| Estimated | 113 | Consumption depends on a stated scenario or assumption. |
| Wiring reference | 24 | Pinouts or contacts are available without a complete consumption model. |
| Unknown | 24 | Consumption data is missing. |

A documented pinout alone doesn't establish power consumption. Check [coverage by part](docs/catalog-power-coverage.md) and the [power model assumptions](docs/electrical-power-profiles.md).

## Connect an AI assistant

An MCP assistant can create a diagram, inspect existing wiring and edit a selection. Try these requests on a relevant circuit.

> Show me every part connected to the 3V3 rail. Which loads have unknown current draw?

> Duplicate this motor and driver three times. Keep the wiring inside each pair and arrange the four pairs in a row.

> Design a two-piece enclosure around this perfboard. Ask me for missing measurements, check USB access and show the model with the lid off.

### Configure your host

For a [packaged installation](docs/software-updates.md#connect-an-mcp-host), use `jumperbench` as the command and `mcp` as the first argument. For a [source build](#run-locally), use the example below in a host that supports local stdio MCP servers. Replace both paths with absolute paths on your computer.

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

MCP Apps hosts can display the workbench inline. For a text-only host, add `--live` to get a companion browser URL. Use `--live-port <port>` to choose a fixed port. Restart the MCP server after an upgrade and refresh the viewer.

Use `render_wiring_diagram` to open a circuit, then read and edit it by ID. To link local project files, pass the folder's absolute path as `workspacePath` when rendering. JumperBench can't infer a chat's project folder. [Workspace and collaboration](docs/workspace-and-collaboration.md) · [MCP reference](docs/spec-reference.md)

### MCP token efficiency

Manual canvas edits and wire tracing make no model requests. An assistant can read just the selected parts and their attached wires, then submit an edit against the current revision. Detailed geometry and complete reports remain available on request.

| Measured task | Full | Focused | Reduction |
| --- | ---: | ---: | ---: |
| Read an 80-part circuit or one resistor and its connections | 2,964 | 135 | 95.4% |
| Design and check an enclosure through print review | 87,615 | 25,570 | 70.8% |

The first row counts response tokens. The second counts requests and visible replies across a scripted CAD workflow. The compact run made three extra calls for specific details and returned the same checked geometry issues, connector access results and print estimates. Both use `o200k_base`. Actual usage varies with the task, model and host. [Benchmark methods and results](docs/token-efficiency.md)

## Inspect a board in 3D

Open **3D → Layout** to place and rotate components, measure distances in millimetres and inspect the board from different angles. These changes leave the wiring diagram and build progress intact. The [browser layout](docs/perfboard-3d.md) works without Python. Use **Export GLB** to continue in Blender.

### Try the enclosure clearance example

1. [Build the source checkout](#run-locally). From the repository root, run the following command and open the printed URL.

   ```sh
   node packages/server/dist/cli.js serve examples/simple-uno-led-button.json --data-dir .local-artifacts/example-data --port 4173
   ```

   This keeps the example separate from your usual circuits. Rerunning the command reloads the original circuit over edits with the same ID in the example folder. Export any changes you want to keep first.

2. Open **3D → Layout → Board → Load layout** and select [`docs/examples/uno-layout.json`](docs/examples/uno-layout.json) from the checkout.
3. In **Enclosure**, find **Above assembly**. With the interior height at **26 mm**, the model has **3.4 mm** of clearance. Change **Height** to **22 mm**. The reading becomes **−0.6 mm**, meaning the controller extends 0.6 mm into the lid.

This example uses an estimated controller shape and excludes the USB cable. Measure your hardware and allow space for connectors, wire bends and solder joints.

## Enclosure design and 3D printing preparation

For solid modeling, [set up CadQuery](docs/agent-cad.md#local-setup) on the local server and [connect an assistant](#connect-an-ai-assistant). In **3D → CAD → Files**, **Share browser layout** replaces the shared placements with your local layout. Existing custom bodies and the CAD case are retained. Ask the assistant to rebuild the preview after a layout change.

- **Model** shows the solids. Hide the lid to inspect the interior and check where dimensions came from.
- **Checks** lists geometry warnings and access checks for features such as USB openings.
- **Print** previews layers and estimates bed fit and shrinkage using a [printer profile](docs/cad-manufacturing.md#choose-a-printer-profile). The profile leaves the design dimensions unchanged.
- **Files** provides generated STEP, STL and 3MF files for eligible parts and a separate CAD project backup.

The built-in layer review is an estimate. [Optional PrusaSlicer integration](docs/cad-manufacturing.md) adds native toolpath checks. Physical fit hasn't been verified with a printed example. Confirm dimensions, clearances and scale in your slicer before printing.

## Use a physical board

In the local workbench, open **Connect board** or **File → Board…** and choose the serial port for a supported **ESP32-S3** board. Connecting alone doesn't install firmware or start outputs.

JumperBench's bundled firmware (**JB stock**) supports configurable inputs, outputs and saved rules. The MCP `device_runtime` tool can send commands to a connected board. Review pin assignments and intended actions before asking an assistant to control hardware.

For firmware installation, backup and recovery, link a local project folder and use **Device settings…**. Flashing requires Python 3.10 or later and a one-time **Set up flashing tools** step. Review the target board and backup options before writing to flash.

See [firmware environments and projects](docs/firmware-environments-and-projects.md) and [flashing, backups and recovery](docs/firmware-flashing-and-backups.md) for prerequisites, MicroPython support and tested board configurations.

## Capabilities and limitations

| Area | Scope |
| --- | --- |
| Circuit simulation | Simplified DC behavior, continuity and wiring checks. No SPICE transient or frequency analysis, CPU emulation or automatic discovery of physical wiring. |
| Hardware | On two ESP32-S3 boards, testing covered backup and restore, JB stock installation, identity detection and read-only status polling. Attached GPIO circuits and MicroPython execution still need physical verification. |
| 3D fit | Checks use the dimensions and obstacles present in the model. Estimated shapes and missing cable paths can affect the result. |
| Storage | The browser demo stores edits in that browser. Local workbenches and MCP sessions share circuits when they use the same data folder. Browser layouts and shared CAD designs have separate storage. |

## Documentation

Start with the [documentation index](docs/README.md) or go directly to a guide.

- [Installation and updates](docs/software-updates.md) · [Standalone launch](docs/standalone.md) · [Browser demo](docs/browser-demo.md)
- [Canvas shortcuts](docs/canvas-controls.md) · [Wiring reference](docs/spec-reference.md) · [Custom components](docs/custom-boards-and-parts.md)
- [3D layout and Blender export](docs/perfboard-3d.md) · [CAD component references](docs/cad-references.md) · [Solid modeling](docs/cad-modeling.md)
- [Agent CAD](docs/agent-cad.md) · [Printer settings and layer review](docs/cad-manufacturing.md) · [MCP benchmarks](docs/token-efficiency.md)

## Development

The repository contains the circuit engine (`core`), Preact workbench (`ui`) and local CLI and MCP services (`server`).

### Run locally

Use Node.js 22 and npm 10 or later. From the repository root, install the dependencies and build the three packages.

```sh
npm ci
npm run build
```

Open the workbench with `node packages/server/dist/cli.js open` or run the [isolated Arduino example](#try-the-enclosure-clearance-example). To serve a circuit with linked files, add `--workspace /absolute/path/to/project` to the `serve` command.

For Streamable HTTP, run `node packages/server/dist/cli.js mcp --http --port 3333`. The local MCP endpoint is `http://127.0.0.1:3333/mcp`.

### Contributing

Run `npm run typecheck` and `npm test` after making changes. See [Contributing](CONTRIBUTING.md) for development workflows and validation instructions.

## Author and license

Created by [Avaxerrr](https://github.com/Avaxerrr) · [Release notes](CHANGELOG.md) · [MIT License](LICENSE).

Bundled firmware includes third-party software. Preserve the [firmware notices and accompanying licenses](packages/server/firmware/NOTICE.md).
