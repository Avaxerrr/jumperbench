# JumperBench Wiring Spec & Reference

This document describes the declarative JSON schema accepted by JumperBench's CLI (`render`, `serve`, `validate`) and MCP tools (`render_wiring_diagram`, `edit_wiring_diagram`).

---

## Top-Level Spec

```json
{
  "id": "optional-stable-id",
  "title": "My Wiring Diagram",
  "description": "Optional subtitle or build note",
  "boards": [ ... ],
  "wires": [ ... ]
}
```

| Field | Required | Description |
| :--- | :---: | :--- |
| `title` | Yes | Diagram title (shown in top bar, SVG export, and Markdown summary). |
| `id` | No | Stable persistence key for checked-off wires & layout overrides. Auto-derived from `title` if omitted. |
| `description` | No | Optional short description displayed under the title. |
| `boards` | Yes | Array of boards, modules, power supplies, or discrete electronic components (may be `[]` for blank scratch sheets). |
| `wires` | No | Array of point-to-point jumper wires connecting `boardId.pinId` endpoints. |
| `canvasGroups` | No | Flat visual frames: `{ id, name, boardIds, color? }`. Each board can belong to one frame; `color` is a six-digit hex value. |

Canvas groups organize the drawing without changing electrical connectivity, wire
filters or guided Build order. Names are required (maximum 80 characters) and
membership must reference existing boards. Empty frames and duplicate/overlapping
membership are rejected. Removing boards removes their frame membership and drops
frames that become empty. Frame bounds follow their members' positions, including
terminal geometry; SVG exports include the frames.

See [board connections and canvas groups](canvas-connections-and-groups.md) for
Workbench and Build controls.

---

## Board / Part Schema

```json
{
  "id": "esp32",
  "name": "ESP32-S3-WROOM-1",
  "subtitle": "DevKitC-1",
  "kind": "mcu",
  "visual": "auto",
  "voltage": "3.3V",
  "value": "220Ω",
  "polarized": false,
  "color": "#1E293B",
  "pins": {
    "left": ["3V3", "GND", "GPIO4"],
    "right": ["5V", "GPIO21", "GPIO22"],
    "top": [],
    "bottom": []
  }
}
```

The optional `rotation` field accepts 0, 90, 180 or 270 clockwise degrees.
It defaults to zero. Rotation applies to the drawing and its terminal locations,
including SVG exports. Pin IDs and electrical properties stay the same.

### Executable behavior programs

Boards may carry an optional version-1 `behaviorProgram`, preserved in circuit JSON
and My Library. It runs in timed power scenarios. See [instructions, limits and
examples](behavior-programs.md). MCP edits accept `behaviorProgram:null` to remove it.

### Electrical power profiles

Boards may include an optional `powerProfile` object using the strict version-1
contract described in [electrical power profiles](electrical-power-profiles.md).
It supports reference-only data, operating-mode loads, switching/linear converters,
composed board systems and battery SOC/OCV models, including canonical supply/return
terminal mappings and evidence. Wires may include `electrical` resistance or copper
geometry. MCP `updateWires` patches those fields; `electrical: null` restores the
historical approximation. See [power scenarios and validation](power-scenarios-and-validation.md).
The field is preserved in circuit JSON, library entries, history and standalone
HTML. SVG export is a drawing, not an embedded circuit/model interchange format.
Use JSON or standalone HTML when retaining the model is required.

Omitting `powerProfile` permits inherited stock/family defaults; `null` suppresses
inheritance. MCP edits accept `resetPowerProfile: true` to remove an instance
override. Call `get_jumperbench_reference` with `topic: "power"` for the full schema
on demand. The ordinary render/edit schemas keep discovery compact while using
the same strict runtime validation, including all-mode port consistency.

Existing circuits still load. Parts without a stored override inherit the current
catalog defaults, including newly added system profiles; their power results may
therefore change or identify previously hidden unknown draw. Stored explicit
profiles remain overrides and physical terminal identities are retained.
Unsupported `powerProfile.version`
values are rejected. New profile-bearing JSON requires a profile-aware app build;
older apps may ignore or drop this field. Standalone HTML carries its bundled
viewer. Application, circuit/storage and firmware versions remain independent.

### Built-in `kind` Values (Open String)

- **Boards & Modules (boxed with PCB silhouettes):** `mcu`, `sensor`, `display`, `module`, `rail`, `psu`, `actuator`
- **Discrete Electronic Parts (frameless / box-free with realistic symbols):** `resistor`, `led`, `capacitor`, `diode`, `transistor`, `mosfet`, `button`, `buzzer`, `potentiometer`, `battery`, `regulator`, `servo`
- **Custom kinds:** Any string registered via `registerComponent()` is accepted.

### Built-in `visual` Silhouettes (Open String)
- `"auto"` *(default — auto-detects from `name`, `subtitle`, and `kind`)*
- `"esp32-s3"` — ESP32-S3 DevKitC (dark PCB, silver WROOM shield, dual USB-C, BOOT/RST)
- `"esp32-devkit"` — Classic ESP32 DevKit V1 (30/38-pin with Wi-Fi PCB antenna & Micro-USB)
- `"seeed-xiao"` — Seeed Studio XIAO (compact thumb-sized board with USB-C & castellated pads)
- `"arduino-uno"` — Arduino Uno R3 (teal notched PCB, USB-B, DC barrel jack, ATmega328P DIP)
- `"arduino-nano"` — Arduino Nano (slim teal PCB, USB port, ICSP header)
- `"rpi-pico"` — Raspberry Pi Pico / Pico W (green PCB, RP2040 chip, BOOTSEL button)
- `"display"` — TFT / OLED / LCD module (dark glass bezel + mounting holes)
- `"breakout"` — Sensor / IC breakout module (blue/purple PCB + mounting holes)
- `"breadboard-rail"` — Breadboard `+` / `−` power bus rail
- `"generic"` — Clean standard module card

---

## Pin Schema & Auto-Inferred Roles

Pins on each side (`left`, `right`, `top`, `bottom`) accept either a **string shorthand** or a **detailed object**:

```json
"pins": {
  "right": [
    "3V3",
    "GND",
    {
      "id": "GPIO21",
      "label": "GPIO21 (SDA)",
      "role": "i2c_sda",
      "voltage": "3.3V",
      "row": "Row 14",
      "aliases": ["D21"],
      "unused": false,
      "note": "Default hardware I2C SDA"
    }
  ]
}
```

Valid `role` values:
`power_5v`, `power_3v3`, `power_vin`, `power_vcc`, `usb_power`, `barrel_power`, `gnd`, `i2c_sda`, `i2c_scl`, `spi_mosi`, `spi_miso`, `spi_sck`, `spi_cs`, `uart_tx`, `uart_rx`, `analog`, `pwm`, `gpio`, `other`.

If `role` is omitted, JumperBench infers it from the label (or pin ID when the
label is absent) and aliases. An explicit role takes precedence.

### UART on a configurable GPIO

In Workbench, right-click the pin and choose **Edit terminal**. Under
**Category / Role**, choose **UART RX** or **UART TX** to match your
firmware, then **Save Pin**. Choose **GPIO / Digital** to clear the assignment.
A receive-only connection needs no return wire.

For example, if firmware receives on GPIO17, keep the stock board and set the
direction on that instance in the circuit JSON.

```json
{
  "id": "esp",
  "template": "espressif/esp32-s3-devkitc-1-n16r8",
  "uartRoles": { "GPIO17": "uart_rx" }
}
```

Use the exact pin ID of a `gpio` terminal. The ESP32-S3 template keeps
`U1TXD` and `U1RXD` as aliases for GPIO17 and GPIO18. Their alternate functions
do not establish the firmware direction. Explicit roles in saved pin lists
still apply. JumperBench checks the declared direction without reading firmware.

In `edit_wiring_diagram`, use `updateBoards` with the board ID and its complete
`uartRoles` map. Omitting the field preserves assignments. An empty map clears
them all on that board.

---

## Wire Schema & Color Presets

```json
{
  "id": "optional-wire-id",
  "from": "esp32.GPIO21",
  "to": "imu.SDA",
  "color": "sda",
  "label": "Optional label",
  "groups": ["I2C", "GY-521"],
  "note": "Connect with short jumper"
}
```

Use a unique wire `id` when possible. The viewer assigns IDs to unnamed wires
and disambiguates repeated IDs. Removing wires or parts preserves surviving
wire IDs. Wire edits resolve pin aliases and match either endpoint order.
Adding an existing connection again leaves it unchanged.

If `color` is omitted, JumperBench automatically chooses a high-contrast semantic color from the connected pins.

- **Semantic Presets:** `5v`, `3v3`, `vin`, `vcc`, `gnd`, `sda`, `scl`, `mosi`, `miso`, `sck`, `cs`, `tx`, `rx`, `pwm`, `adc`, `gpio`
- **10-Color Dupont Ribbon:** `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `white`, `gray`, `brown`, `black`
- **Custom Hex:** Any `#RRGGBB` value (e.g. `"#14B8A6"`).

---

## Built-in Safety Guardrails

| Rule ID | Severity | Checks For |
| :--- | :--- | :--- |
| `direct-power-short` | Error | Positive power rail (`5V`/`3V3`/`VIN`/`VCC`) wired directly to `GND`. |
| `overvoltage-mismatch` | Error | `5V` supply/logic driving a `3.3V`-only pin/board without a level-shifter/divider note. |
| `missing-common-ground` | Warning | Signal wires connecting two boards that don't share a common `GND` reference. |
| `uart-crossover` | Warning | Both endpoints are TX or both are RX. |
| `uart-unassigned` | Info | A UART endpoint connects to a GPIO with no assigned direction. |
| `i2c-swap` | Warning | `SDA → SCL` accidental crossover. |
| `wired-unused-pin` | Warning | Wire connected to a pin marked `unused: true` or `NC`. |
| `led-missing-resistor` | Error / Warning | LED connected straight to a power rail or MCU GPIO without a series resistor. |
| `led-current-check` | Error / Warning | Computes real LED current `I = (Vs − Vf) / R` from typed props; flags over-current burnout or `Vs ≤ Vf`. |
| `capacitor-overvoltage` | Error / Warning | Flags capacitors whose typed `ratedVoltageV` is exceeded (or has <15% margin on electrolytic caps). |
| `mosfet-gate-threshold` | Warning | Warns when a `3.3V` MCU GPIO drives a non-logic-level MOSFET whose `vgsThresholdV` is too high to saturate cleanly. |
| `board-pin-constraints` | Error / Warning / Info | Flags `ESP32-S3 N16R8` Octal PSRAM-reserved pins (`GPIO35–37`), high-current servos powered from MCU `3.3V`, and boot strapping pin notes. |
| `reverse-polarity` | Error | Polarized part (LED, electrolytic capacitor, diode) wired backwards (`+` to `GND` or `−` to `VCC`). |

---

## Incremental MCP Patching (`edit_wiring_diagram`)

Open the app with `render_wiring_diagram`, then read the intended diagram with `read_wiring_diagram` (omit `diagramId` to list diagrams). Each edit must name that diagram and the revision just read. `edit_wiring_diagram` applies changes to the authoritative shared circuit, re-runs safety checks, and refreshes the existing matching canvas without requesting another app panel. It returns compact changes and safety results; full circuit details are available through reads. On a revision conflict, read again and reassess the edit rather than retrying blindly.

```json
{
  "diagramId": "my-wiring-diagram",
  "expectedRevision": 4,
  "addBoards": [
    { "id": "r1", "kind": "resistor", "value": "220Ω" }
  ],
  "removeWires": [
    { "from": "uno.D13", "to": "led.IN" }
  ],
  "addWires": [
    { "from": "uno.D13", "to": "r1.A", "color": "green" },
    { "from": "r1.B", "to": "led.IN", "color": "green" }
  ],
  "updateBoards": [
    { "id": "r1", "value": "330Ω" }
  ]
}
```

| Field | Type | Description |
| :--- | :--- | :--- |
| `diagramId` | `string` | Required. Explicit shared circuit identity; independent of the last diagram rendered or tab selected elsewhere. |
| `expectedRevision` | `integer` | Required. Revision returned by the latest read. Outdated revisions are rejected without modifying the circuit. |
| `title` / `description` | `string` | Optionally rename the diagram or update its description. |
| `addBoards` | `BoardSpec[]` | Add new boards or discrete parts (`id` optional; `pins` optional for standard parts). |
| `updateBoards` | `BoardPatch[]` | Patch metadata, values or absolute `rotation` (0, 90, 180 or 270 clockwise degrees) by `id`. Each part turns around its own center. |
| `rotateBoards` | `{ ids, degrees }` | Turn a selection together around its center by 90, 180 or 270 clockwise degrees. |
| `duplicateBoards` | `{ ids, at?, includeInternalWires? }` | Duplicate parts in the current diagram and return new IDs. |
| `copyFromDiagram` | `{ diagramId, expectedRevision, ids, at?, includeInternalWires? }` | Copy and paste directly from another saved diagram. Supply its ID and revision inside this object. |
| `restoreStockGeometry` | `string[]` | Restore stock geometry for these component IDs while keeping the same wire endpoints. |
| `allowCustomGeometry` | `boolean` | Explicitly allow a deliberate departure from the stock geometry. Prefer rotation for orientation changes. |
| `removeBoards` | `string[]` | Remove board IDs (automatically cleans up attached wires). |
| `canvasGroups` | `CanvasGroup[]` | Replace the complete set of visual frames; `[]` ungroups all components without deleting them. |
| `addWires` | `WireSpec[]` | Connect new wires (`from`, `to`, optional `color`, `groups`, `label`, `note`). |
| `removeWires` | `(string \| { from, to })[]` | Remove wires by wire ID or by `{ from, to }` pin pair (matches either direction). |
| `dryRun` | `boolean` | Validate patched circuit & safety rules without mutating stored state or updating the viewer. |

Use `change_diagram_history` with `diagramId`, `expectedRevision`, `direction` (`undo` or `redo`), and a unique `requestId` to reverse one complete AI/manual transaction. Reuse the request ID only when retrying that same history operation after an uncertain response. Each circuit write increments its revision. Checklist, colors, pan and zoom do not. App board/group moves opt into revisioned layout history through `save_diagram_state.recordLayoutHistory`; legacy placement saves that omit that flag retain their previous behavior. Undo/redo restores positions while preserving current checkmarks and wire colors. Safety warnings do not prevent saving an unfinished circuit.

### Rotate, duplicate or copy a subcircuit

Use `updateBoards: [{ "id": "r2", "rotation": 90 }]` to set a single angle.
For a relative turn of several parts, keep the existing pin arrays and use
`rotateBoards` instead. This example turns a driver stage clockwise, then
duplicates it at a new position in the same transaction.

```json
{
  "diagramId": "fan-control",
  "expectedRevision": 6,
  "rotateBoards": { "ids": ["q1", "r1", "r2"], "degrees": 90 },
  "duplicateBoards": { "ids": ["q1", "r1", "r2"], "at": { "x": 600, "y": 220 } }
}
```

For cross-tab reuse, read both diagrams first. The outer ID and revision
identify the destination. Only that diagram gets an undo entry.

```json
{
  "diagramId": "new-controller",
  "expectedRevision": 1,
  "copyFromDiagram": {
    "diagramId": "fan-control",
    "expectedRevision": 7,
    "ids": ["q1", "r1", "r2"],
    "includeInternalWires": true
  }
}
```

Edits apply ordinary board and wire changes, stock restoration, absolute
angles, group rotation, then a single copy operation. Choose one rotation
per component and one source per request. Copies preserve part settings,
orientation, spacing and wires between selected parts. Set
`includeInternalWires` to `false` to omit those wires. External connections,
canvas frames, checklist progress and the viewer clipboard stay untouched.

The optional `at` point sets the upper left in canvas pixels, snapped to the
10 px grid. Without it, copies start 40 px down and right of the source.
The workbench offsets coincident positions. The response includes
`copied.boardIds` (old ID to new ID) and `copied.wireIds` (new wire IDs).
Use `dryRun: true` to preview the ID mapping and safety checks before saving.
After a conflict, read both circuits again before retrying.

## Physical-device MCP tools

`device_runtime` uses already-installed firmware. Required fields are `diagramId`, `port` and `runtimeKind` (`auto`, `jb-stock`, `micropython` or `serial`); `command` is optional. Auto checks identity without automatically interrupting Python or starting outputs.

- JB stock supports `hello`, `status`, `configure`, `start`, `stop`, `write` and `i2c-scan`. Configure saves/stops a project; starting, writing and scanning affect hardware and require the intended pins/action.
- MicroPython execution explicitly interrupts existing code and runs on the MCU with an eight-second bound. An empty command identifies the runtime.
- Serial mode passively observes for two seconds. Returned observations are not proof of physical wiring.

`device_history` is read-only and requires a circuit linked to a local workspace:

| Field | Behavior |
| --- | --- |
| `diagramId` | Required circuit identity |
| `action` | `list` (default), `get`, or `backups` |
| `limit` / `offset` | List pagination; default 5, maximum 20 per page; response may include `nextOffset` |
| `jobId` | Operation UUID for `get` |
| `includeLogs` | Default false; request only when diagnosing |
| `tailCharacters` | Requested log tail; default 2,000, maximum 12,000 characters |

History returns operation summaries, available firmware identity/hashes and backup metadata, never backup binaries. Older records may lack artifact identity. An unknown result means completion is unconfirmed, not successful. This tool does not connect, flash, start outputs or delete files.

The app-only `device_firmware` tool handles reviewed installation and backup removal; agents do not have direct model-visible flashing/deletion tools. See [runtime details](firmware-environments-and-projects.md) and [history/storage limits](firmware-flashing-and-backups.md#ai-readable-history).
