# Documentation

Start with the [project overview and setup](../README.md). This index links the
user guides, development references, performance measurements and validation
records maintained in this repository.

## Using the workbench

| Guide | What it covers |
| --- | --- |
| [Install and update JumperBench](software-updates.md) | Managed npm installations, release checks, rollback and local development. |
| [Open the standalone workbench](standalone.md) | Launch a local browser window, create a Windows desktop shortcut and share circuits with an MCP host. |
| [Browser demo](browser-demo.md) | Greenhouse playground, available tools, browser persistence and automatic GitHub Pages updates. |
| [ESP32 catalog](esp32-catalog.md) | Exact carrier revisions, verified sources, pin restrictions and simulation limits. |
| [Component catalog](component-catalog.md) | Search by use, category or manufacturer, and check model coverage. |
| [Motors and power distribution](motors-power.md) | Brushless windings, LiPo packs, BECs, power distribution, MB102 and bridge rectifiers. |
| [Flight electronics](flight-parts.md) | Generic and manufacturer-specific controllers, ESCs, contact order and harness caveats. |
| [Starter-kit essentials](kit-essentials.md) | Barrel inputs, tactile and tilt switches, four-lead RGB LEDs, optical parts, diodes and package settings. |
| [ICs and LED displays](kit-ics.md) | TI pinouts and supply models, Kingbright seven-segment displays and LED bar graphs. |
| [DIP switches, speakers and crystals](kit-passives.md) | Contact pairs, load assumptions and body estimates. |
| [Component appearance](component-appearance.md) | Photo/source coverage, board colors, package overviews and visual accuracy limits. |
| [Agent CAD](agent-cad.md) | Mechanical assemblies, STEP references, parametric parts, fit checks and manufacturing files. |
| [Component references](cad-references.md) | Identify hardware, compare dimensions and reuse STEP or photo references. |
| [Mechanical modeling](cad-modeling.md) | Shape parts, add closures, check access and exchange meshes with Blender. |
| [Print review](cad-manufacturing.md) | Check orientation, inspect layers and run local PrusaSlicer. |
| [3D perfboard](perfboard-3d.md) | Arrange components, measure the assembly, check enclosure clearance and export to Blender. |
| [Canvas controls](canvas-controls.md) | Shortcuts, mouse gestures, component search, cutting, keyboard focus and Build controls. |
| [Electrical power profiles](electrical-power-profiles.md) | Custom/stock supply-load profiles, DC model assumptions, converter accounting, provenance and validation limits. |
| [Executable behavior programs](behavior-programs.md) | Timed GPIO, reads, control flow, operating modes and typed device commands. |
| [Charging and protection](charging-and-protection-models.md) | MCP73833 CC/CV, battery SOC and delayed protection with external switching devices. |
| [Power management](power-management-models.md) | Configured USB-PD/PoE boundaries, source selection and ordered rails. |
| [PCA9685 outputs](pca9685-model.md) | Bare-chip/carrier output modes, OE, timed PWM and mean-voltage limits. |
| [A4988 stepper driver](a4988-stepper-model.md) | Translator, microstep current limits, timed wake/steps and power accounting. |
| [Device software models](device-software-models.md) | Semiconductor transfer/breakdown, coils, relay contacts, PIR timing and host fixtures. |
| [Power scenarios and validation](power-scenarios-and-validation.md) | Combined board models, wire resistance, battery/thermal scenarios, analytical ripple and recorded-measurement comparison. |
| [Catalog power coverage](catalog-power-coverage.md) | Every catalog entry's electrical support, configured scenarios, manufacturer references and remaining unknowns. |
| [Espressif carrier power models](espressif-board-power.md) | Exact USB/header routing, regulator topology, supply restrictions and assembly measurements still needed. |
| [Other MCU and SBC power models](mcu-sbc-board-power.md) | Arduino, Pico, XIAO, Nucleo and Linux-board supply assumptions and hardware characterization requirements. |
| [Peripheral power models](peripheral-power-models.md) | Sensor, interface, display and driver operating scenarios, auxiliary unknowns and primary sources. |
| [Breakout VIN and signal domains](peripheral-vin-domains.md) | Regulated 3–5V sensor inputs, separate 3Vo outputs, VIN-dependent bus pull-ups and stock jumper conditions. |
| [Passive DC models](passive-dc-models.md) | Configured resistance, diode and winding models, their applicability and the transfer behavior still unsupported. |
| [Connections and groups](canvas-connections-and-groups.md) | Component/group connection views, membership, movement, scoped arrangement, bulk disconnect and undo. |
| [Workspace and AI collaboration](workspace-and-collaboration.md) | Project files, shared saves, targeted MCP tools, concurrent edits and reconnecting after an update. |
| [Firmware environments and projects](firmware-environments-and-projects.md) | Supported board environments, stock projects and physical runtime controls. |
| [Flashing and backups](firmware-flashing-and-backups.md) | Firmware installation, recovery, saved backups and operation history. |

## Developing and extending JumperBench

| Reference | What it covers |
| --- | --- |
| [Custom boards and components](custom-boards-and-parts.md) | Per-family component files, starter packages, registration, properties, artwork, simulation, safety and icon choices. |
| [Wiring spec and MCP reference](spec-reference.md) | Circuit JSON, pins, wires, canvas groups, incremental editing and physical-device tools. |
| [Contributing](../CONTRIBUTING.md) | Workspace structure, development commands and extension recipes. |
| [Release notes](../CHANGELOG.md) | Prepared/published release batches, compatibility changes and migration notes. |

## Performance and verification

- [Token efficiency](token-efficiency.md): measured reductions, group overhead,
  payload boundaries, preservation checks and reproducible benchmark commands.
- [Validation and test evidence](../CONTRIBUTING.md#validation-and-test-evidence):
  recorded automated/browser checks, reproduction commands and coverage limits.
- [Raw benchmark reports](benchmarks/): machine-readable measurements and
  acceptance evidence, sanitized for publication. Historical reports describe
  the revision they tested; read their provenance before comparing results.

## Maintainer working notes

Private project instructions, planning and audit notes are kept locally in
`agents_docs/`, outside the intended commit/publication scope. Its local index references these public guides.
Those private files are not distributed with this documentation; public
development and validation instructions are in [Contributing](../CONTRIBUTING.md).
