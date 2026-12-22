# Adding Custom Boards & Components to JumperBench

JumperBench supports adding custom boards and parts at **three different levels**, depending on whether you are using an **AI agent**, editing **manually in the browser**, or **extending the codebase** with custom PCB artwork.

---

## Capability Matrix (What Works Today)

| What you want to add | AI (MCP / JSON) | Manual UI (No Code) | Code / Plugin Registry |
| :--- | :---: | :---: | :---: |
| **Any custom board with any pinout** (STM32, Teensy, motor driver, custom PCB, etc.) | **Yes** (declarative JSON) | **Yes** (`+ Add Part` → `Custom Board` + `✎`) | **Yes** |
| **Save & reuse custom boards across diagrams ("My Library")** | **Yes** (exposed in `get_jumperbench_reference`) | **Yes** (`Save to Library` + `My Library` tab + JSON Import/Export) | **Yes** |
| **Pins on all 4 sides** (left, right, top, bottom) + custom labels, roles, voltages, aliases | **Yes** | **Yes** (right-click pin or `✎ Edit Part`) | **Yes** |
| **Pick built-in physical silhouette + custom PCB color** | **Yes** (`visual` + `color`) | **Yes** (`✎ Edit Part`) | **Yes** |
| **Brand-new physical PCB silhouette SVG** (e.g., exact Teensy 4.1 or Raspberry Pi 5 board outline & ports) | *Not yet* (uses built-in silhouettes) | *Not yet* (no UI SVG uploader yet) | **Yes** (`registerBoardSilhouette`) |
| **Brand-new discrete frameless electronic symbol** (e.g., inductor, optocoupler, relay coil) | *Uses generic/custom module unless registered* | *Uses generic/custom module unless registered* | **Yes** (`registerComponent`) |
| **Custom electronics safety rule** | Automatic once registered | Automatic once registered | **Yes** (`registerSafetyRule`) |

> **Why can't AI pass raw SVG in JSON specs?**
> Keeping specs purely declarative (no raw SVG strings) keeps AI prompts **small & token-efficient**, avoids accepting arbitrary SVG markup in MCP specs, and ensures pins always line up cleanly with the orthogonal wire router.

---

## Reuse stock parts and check their geometry

Search `get_jumperbench_reference` with `topic: "components"` and a specific
query. Prefer a catalog ID or manufacturer template and omit `pins` to keep
the registered pinout. For example, use
`{"id":"r2","catalogId":"resistor-10k","rotation":90}` to turn a resistor
with its terminals. For a different resistance, set the value or electrical
properties. Wire routing does not require changing which side a lead exits.

For new stock overrides, `render_wiring_diagram` and `edit_wiring_diagram`
check terminal sides, order, IDs and silhouette. The
check uses registered presets, manufacturer records and family terminal
policies. Whole-part rotations, canvas sizing and supported polarity swaps remain available.
For an intentional custom package, set `allowCustomGeometry: true` on that
request. A custom logical board can define its own terminals directly.
For instance, the [battery LED driver](../examples/arduino-battery-led-driver.json)
places both capacitor and button leads on the left. Include
`allowCustomGeometry: true` when rendering that exact drawing through MCP.
Existing saved versions still open without a flag.

Open a saved part in the inspector to review stock differences. **Restore
stock geometry** returns terminals to their registered slots by ID and
resets a custom silhouette. Wires, labels, canvas sizing, settings
and rotation are retained. Undo restores the previous drawing. If terminal
IDs or the family differ, inspect the mapping manually before replacing
the part. Legacy and intentionally customized drawings stay editable.

Agents can review the optional `stock` field on reads, renders and edits.
For example, send `restoreStockGeometry: ["r2","r4"]` with the diagram ID
and expected revision to `edit_wiring_diagram` when `canRestore` is true.
A `suggestedCatalogId` is a possible match by name and value. Check its
pinout before using it. Suggestions never substitute a part automatically.

## Source organization and starter files

Each built-in component family now lives under `packages/core/src/parts/<kind>/`.
Its `definition.ts` owns catalog variants, default pins, editable properties/help,
value formatting, terminal policy and supported controls. Artwork, simulation and
component-specific safety checks are separate files beside it when needed.
Manufacturer boards and modules have individual records under `parts/boards/`.

The old `components.ts`, `componentSpecs.ts`, `physicalComponents.ts` and database
category files remain compatibility exports. Existing kind names, catalog IDs,
manufacturer template IDs and terminal IDs are preserved.

| Start with | Use it for |
| --- | --- |
| [variant.example.ts](../packages/core/src/parts/examples/variant.example.ts) | Another value/color of an existing family |
| [module.example.ts](../packages/core/src/parts/examples/module.example.ts) | A sensor/display/module using existing artwork |
| [board.example.ts](../packages/core/src/parts/examples/board.example.ts) | An MCU board, exact firmware pin mapping and custom connector artwork |
| [component.example.ts](../packages/core/src/parts/examples/component.example.ts) | A new discrete family with properties and custom artwork |
| [simulation.example.ts](../packages/core/src/parts/examples/simulation.example.ts) | An optional steady-state DC model |
| [source.example.ts](../packages/core/src/parts/examples/source.example.ts) | A primary supply with a DC model, catalog icon and power ratings |
| [topology.example.ts](../packages/core/src/parts/examples/topology.example.ts) | Independent supply outputs and multi-channel power/firmware paths |
| [workflow.example.ts](../packages/core/src/parts/examples/workflow.example.ts) | A controller family, configurable peripheral, and isolated signal references |

The examples are typechecked and exercised by tests, but are **not registered in
the shipped catalog**. Their fictional board ratings are teaching data.

### Add a part

1. Copy the closest example into a new family folder or a board record. Rename its
   identifiers and replace example data with verified pinouts and ratings.
2. For a new family, define its pins, artwork and properties. Reuse an existing kind
   for a variant or ordinary breakout; a new kind is unnecessary for every model.
3. Export a `PartPackage`, then import and register it in
   [`parts/extensions.ts`](../packages/core/src/parts/extensions.ts):

   ```ts
   import { registerPartPackage } from "./register.js";
   import { myPart } from "./my-part/definition.js";

   registerPartPackage(myPart);
   ```

4. Run `npm run validate:parts`, `npm run typecheck`, `npm test` and `npm run build`.
   Restart an existing MCP server and refresh its viewer to load the new bundle.

This shared startup file runs in the browser, server and generated standalone
viewer. A package can contain `components`, `templates`, `boards` and `silhouettes`.
A board database record generates its catalog entry automatically; no second
catalog record or UI/MCP edit is needed. Explicit historical catalog aliases remain
supported. Add Part, Quick Add and MCP share catalog discovery/search.

For source-linked PCB artwork, set the record's `spec.color` to an approximate
photo-verified solder-mask color and cite that appearance source separately from
the pinout source. Revised overview/PCB renderers choose contrasting label colors;
an explicit instance color overrides the default. Use `ic-package` for a bare IC
pinout or `package-reference` for another non-PCB assembly when a fabricated
breakout would be misleading. These are schematic terminal overviews, not exact
package outlines. `module-overview` presents a verified PCB's wiring terminals
without inventing chip placement, heatsinks or mounting holes. See
[appearance coverage and limits](component-appearance.md).

For AI wiring, a narrow `get_jumperbench_reference` component query includes
effective `pinIds` when at most five catalog entries match. Component searches
also include six to eight matches if they total at most 48 pins. This resolves inherited
defaults as well as explicit template pinouts, so custom families need no extra
MCP wiring table. Broad catalogs omit pin lists to keep discovery compact.

Instantiate a palette preset with its discovered `catalogId`, for example
`{ "id": "limit", "catalogId": "switch-limit-spdt" }`. This hydrates the same
COM/NC/NO contacts and defaults as Add Part. A manufacturer `template` takes
precedence when both selectors are supplied. Explicit instance fields and property
values override preset defaults; unknown historical catalog IDs retain custom-part
behavior.

### Optional behavior

- `guide.properties` describes number/select/text controls, defaults, optional
  presets, hints and advanced fields. The inspector renders these automatically.
- `hydrateProps`, `formatValue` and `propertyPatch` keep old string values, typed
  settings, voltage and polarity consistent. Core edits apply the same rules as UI
  edits. A board record can override properties through `definition` without
  introducing a new kind. Reset uses these same policies; family-specific defaults
  live with the part definition rather than in the shared reset action.
- `terminals` declares fixed pinouts, optional physical ordering/pitch and polarity
  controls. Keep terminal IDs stable when moving physical slots. `measure` overrides
  default dimensions for both frameless components and boards, including physical
  terminal layouts. Bounds expand when needed to fit the declared terminal pitch.
  Dense socket grids can provide `terminals.positions(board, size)`: a map from
  every physical terminal ID to local `{ x, y, dx, dy }` coordinates. `size` includes
  width, height and headerHeight. Return finite coordinates for every terminal;
  preserve IDs when resizing. `terminals.hideLabels` lets grid artwork supply
  row/column legends while sockets retain their accessible IDs and tooltips.
  Physical connector centers still take precedence for USB/barrel terminals.
- Keep `pin.label` as the authored board/package name and `pin.row` as the
  physical header/pad position; use aliases for chip GPIO names and alternate
  functions. Shared pin-label helpers keep canvas/SVG text consistent, show
  positions in details and minimally disambiguate repeated non-power labels.
  Automatic top/bottom spacing uses visible label widths. Custom board sizes may
  expand to preserve readable labels and minimum contact spacing; terminal/grid
  coordinate policies still take precedence.
- A silhouette's `connectors` supplies the centers used by artwork, hit targets and
  routing. Draw the receptacle through this hook, rather than drawing a second
  unconnected connector in the SVG body.
- `icon` supplies SVG path data (and an optional viewBox) for catalog/search/info
  icons. Family defaults and model-specific overrides use the same UI renderer.
- `trace` describes visual path traversal. Use `"pair"`, `"role-bus"`, or a function
  returning local terminal pairs such as `[["A_IN", "A_OUT"], ["B_IN", "B_OUT"]]`.
  Separate channels remain separate. It is independent of DC conduction and the
  multimeter's continuity policy.
- `bonds(board)` declares unconditional copper connections between distinct
  physical terminal IDs. These pairs participate in simulation, continuity,
  supply, firmware and visual graphs, including tracing with passives disabled.
  Use this for duplicate header contacts and breadboard strips. Do not infer bonds
  from matching aliases or roles. Do not use bonds for an active buffer, I2C mux,
  motor driver, translator, resistor or separate voltage domains. The shared solver
  supplies a small connection resistance; avoid stamping the same bond again in a
  part model. A duplicated MCU pad should have one controllable canonical GPIO;
  mark the secondary contact `gpioOutput: false` to prevent conflicting drivers.
- `simulation` supplies structural connections, per-iteration stamps, optional
  readouts and optional continuity pairs. A declared model replaces shared behavior
  for every kind, including MCUs, batteries and PSUs. Explicit models also replace
  automatic ground and rail ties: ground roles do not connect isolated domains.
  For common grounds, declare the pair in `connections`, stamp a low resistance,
  and include the pair in `continuity` if the meter should beep. Hooks use local pin IDs and can
  keep scratch state for one simulation run. `source(a, b, voltage, resistance)`
  registers a primary supply for current totals and short detection. For a regulator
  or driver powered by another source, pass `{ primary: false }` as the fifth
  argument to avoid counting upstream power twice. `driving: false` suppresses active
  drive propagation; `shortCircuitMa` can override the default 2000 mA short threshold.
  Readout `detail` controls whether a status badge is displayed, including idle states.
  `sourceCurrentMa(pinId)` reports primary output current, including loads behind
  bundled MCU power cables, without counting that current twice in bench totals.
  Capacitors remain open in steady-state DC;
  this engine does not provide transient or CPU simulation.
- `controller: true` identifies a controller family without a special kind name.
  A board firmware declaration also identifies a controller; a model-specific
  `controller: false` can opt out. Discovery, layout, firmware and bus safety use
  the same identity policy. The shared MCU electrical model remains a legacy
  default; new families provide their own simulation model.
  Set `firmwareExport: false` when a board has no verified mapping for the offered
  firmware languages. A Linux header profile also disables GPIO/USB controls,
  declares no generated power sources and models only documented passive ties.
- `power.profile` supplies a reusable versioned declarative power profile, either
  directly or through a `(board) => profile` factory. Stock records can put the same
  data in `spec.powerProfile`; custom instances use `powerProfile` directly. Instance
  data takes precedence, followed by stock defaults and the family factory. Explicit
  `null` suppresses profile inheritance; omit/reset the instance field to restore
  the component default (`resetPowerProfile: true` through MCP edits).
  Profiles are aggregate steady-state electrical overrides: their declared loads
  replace the board's previous internal model and legacy GPIO/USB controls, while
  explicit passive copper bonds remain. They do not add a second copy of the same
  internal consumption. External connected components retain their own models.
  A `system` profile explicitly combines own loads, internal conductive paths,
  switching/linear stages and GPIO powered from its declared logic supply. A
  `battery` profile supplies its configured SOC/OCV and resistance model. These
  variants avoid removing useful modeled board behavior when adding consumption.
  All modes declare identical canonical load IDs and supply/return terminals; use
  explicit zero-current or zero-power values for off loads rather than omitting a
  supply. Evidence records provenance and conditions, not hardware certification.
  See [electrical power profiles](electrical-power-profiles.md) for the contract,
  numerical limits, examples and unsupported behavior. A new pinout-only board
  remains unspecified until a supported model or consumption data is supplied;
  authoring a profile does not require adding cases to each consumer.
  Raw circuit JSON and standalone HTML retain inheritance when an instance does
  not contain an explicit profile; those exports require the same stock/family
  definitions in the consuming build. The power-report export freezes resolved
  profiles, terminals, simulation inputs and build identity for reproducible
  analysis. Saving a normalized board to My Library also materializes its profile.
- `power.shortConnections` declares copper/contact paths for source-short checks.
  Return only actual conductive contacts in the current switch/fuse state. A
  consuming load or a resistance that merely triggers a continuity-meter beep is
  not a copper path. Shared checks also include wires and declared passive bonds.
- `power.draw` supplies legacy typical/peak current estimates, and `power.sources` supplies
  output pin IDs, voltages, maximum currents and optional enable flags for static
  power budgets. These ratings are separate from live simulated currents. They also
  supply normalized output pin voltages, so generic voltage checks work for new
  source kinds. USB and barrel cables discover enabled, compatible outputs through
  this metadata, including supplies with new kinds. Outputs are independent by
  default; set the same `railId` only for terminals sharing one electrical output
  and current limit. Labels are display text and never join rails.
  For the shared MCU model, `power.inputPins` explicitly lists permitted external
  supply terminals; an output-only 3.3V pin must not become a board power input.
  Omitting this field preserves legacy input inference. USB cable handling remains
  separate from header supply selection.
  In board records, `electrical.typicalMa` and `electrical.peakMa` are optional.
  Address-only I2C metadata does not create a supply load or a current rating;
  unknown draw remains excluded from budget totals and is reported as unspecified.
- `power.connections(board, input)` describes conductive supply paths for static
  budgets, such as fuses, connectors and switches. Return local terminal pairs;
  keep independent channels separate, and return no pairs for an open switch.
  This is separate from visual trace, simulation island connections and meter
  continuity. Chains can use generic terminal roles without losing budget or
  voltage checks. Completed circuits and proposed wires share voltage validation.
- `power.loads` optionally declares per-input `{ pinId, typicalMa, peakMa }` ratings
  for components using independent supply rails. It replaces the whole-board
  `power.draw` estimate so each rail is charged only for its connected inputs.
- `power.returnPin(board, pinId)` selects the reference for power ports and signals
  when a part has multiple ground domains. Return `null` for an isolated signal
  that requires no common ground. Common-ground safety and the meter share
  terminal-level continuity; explicit models declare ground bonds in `continuity`.
  Generic connectors used for ground paths should also declare their continuity.
  See the topology and workflow starters for complete examples.
- `controls` opts into switches, potentiometers, GPIO, USB power and LED color.
  GPIO flags apply to both the inspector and canvas shortcuts. USB controls update
  `input.mcuUsbPower[board.id]`; a custom model decides how that state affects its
  circuit. Setting a flag to `false` disables its UI, and unspecified override flags
  inherit the family setting.
- `safety` supplies scoped checks for one part; `safetyRules` supplies circuit-wide
  checks. Generic voltage, power-budget and bus rules still use electrical metadata.
- `power.usb` declares USB power capability independently of current-draw ratings.
  Pin profiles can set `inputOnly` or `gpioOutput: false` to exclude a terminal
  from output controls and forced simulation drives; `gpioOutput: false` also
  excludes reset/NC terminals from generated firmware pin assignments.
- `firmware` in a board record declares its family and optional exact language pin
  names. A firmware declaration identifies a controller even when it uses a new
  kind. Legacy custom boards retain name/alias inference as a fallback.
- `firmwarePassThrough: true` connects a two-terminal series part for firmware pin
  mapping. For multi-channel parts, provide a function returning exact local
  terminal pairs. Traversal supports chains, branches and cycles without crossing
  unrelated channels. `firmwareTarget` uses the part's name for generated constants.
  Both hooks can be overridden in a board record's `definition`.
- Board records can also override `measure`, `minHeight` and `pinPitch`; these
  hooks are checked by the public TypeScript API and applied by layout. An explicit
  `pinPitch` is preserved on all four edges; bounds expand to fit it rather than
  silently compressing or stretching the pitch.

Support is explicit: registering a picture does not supply an electrical model or
physical driver. MCP reports component capabilities separately. Existing primary
source/MCU power handling remains the default in the shared solver and can be
replaced with a model; per-family discrete, regulator, relay and motor-driver models
live with their definitions.

Physical device implementations stay server-side, under `packages/server/src/devices/`.
The existing ESP32-S3 runtime adapter retains its protocol and pin restrictions.
Adding a drawable board does not enable flashing or runtime operations for it;
new hardware support requires its own verified adapter and firmware work.

### Validation and compatibility

`npm run validate:parts` builds core and validates the loaded catalog: IDs,
references, effective family/model property defaults/options, terminal identities/order,
trace, continuity, power and firmware terminal pairs, source rail identities and
consistent shared-rail ratings, icons, firmware mapping pin references,
SVG coordinates in both themes and a smoke run of each default simulation model.
One-line board specs inherit template settings (including merged properties, color,
polarity and sizing); explicit instance settings override those defaults. Reset
uses the selected catalog entry's voltage and properties, including voltage-only
presets and new families' `propertyPatch` rules. Duplicate package IDs fail
before registration starts. The individual registration APIs also remain public;
intentional replacement uses `{ replace: true }` for components and board records.

Keep saved kind names, template IDs and pin IDs unchanged. When changing a real
pinout, add a revision-specific board record. Tests cover historical part IDs,
example circuit/library round trips, connector alignment, simulation and the new
starter workflow. The normal core `typecheck` also checks every core test and
compile-only positive/negative extension API contract; tests are excluded only
from the production build, not from type checking.


### Workflow audit coverage

New parts using these contracts require their files and registration in
`parts/extensions.ts`. The checks below exercise public entry points rather than
adding separate UI, server or export registrations.

| Path | Evidence |
| --- | --- |
| Startup and shared catalog | `extensionStartup.test.ts` registers all starter packages through the startup manifest |
| UI Add Part / Quick Add / controls | UI `PartAuthoring`, `ExtensionControls`, and `PowerTopology` tests |
| MCP discovery and rendering | Server `partAuthoring.test.ts` searches a new family and renders a circuit using new parts |
| Normalize, properties, reset, save/reload | `componentWorkflow.test.ts` checks circuit/library round trips and typed property edits |
| Layout and both SVG themes | Whole-workflow rendering plus exact, fractional, four-edge pitch and undersized-bound tests |
| Simulation and meter | Source, switch, isolated-domain, bundled-cable and explicit-model regressions |
| Safety and static budgets | Chained power paths, input-specific loads, signed voltages, generic output terminals, isolated references, and proposed-wire checks |
| Firmware and bus safety | Shared controller identity and terminal paths through multi-channel connectors; chains, branches, cycles, I2C and SPI |
| Authoring types | Core tests and positive/negative API contracts are included in normal type checking |

Remaining kind checks implement shared built-in electrical models, legacy reset
selection, built-in-only compatibility exports, or optional specialized drawings
and calculations. Registered models, catalog identities, artwork, property,
connection and safety policies supply the extension behavior. New solver
primitives, new UI control types, or physical hardware adapters are framework
features beyond adding a part with the current contracts.

## Method 1: Adding Any Custom Board via AI (Zero Code)

An AI agent does **not** need a board to be pre-registered in JumperBench to wire it. Just declare it inside `boards[]` with its `id`, `name`, `kind`, optional `visual` silhouette, optional `voltage` / `color`, and its `pins` on any edge (`left`, `right`, `top`, `bottom`).

JumperBench automatically:
- Calculates the board height & width to fit every pin cleanly
- Infers pin electrical roles (`5V`, `3V3`, `GND`, `SDA`, `SCL`, `TX`, `RX`, `MOSI`, `MISO`, `SCK`, `CS`, `ADC`, `PWM`, `GPIO`) from pin names
- Colors power/signal wires and runs all safety checks (`VCC→GND` shorts, `5V→3.3V` mismatches, missing common ground, UART/I2C swaps)

### Example: STM32 "Blue Pill" + Custom Motor Driver (AI JSON Spec)

```json
{
  "title": "STM32 Blue Pill + TB6612FNG Motor Driver",
  "boards": [
    {
      "id": "stm32",
      "name": "STM32F103C8T6",
      "subtitle": "Blue Pill (3.3V)",
      "kind": "mcu",
      "visual": "esp32-devkit",
      "voltage": "3.3V",
      "color": "#1D4ED8",
      "pins": {
        "left": ["VBAT", "PC13", "PA0", "PA1", "GND", "3V3"],
        "right": ["5V", "GND", "PB6", "PB7", "PA8", "PA9"]
      }
    },
    {
      "id": "driver",
      "name": "TB6612FNG",
      "subtitle": "Dual H-Bridge",
      "kind": "module",
      "visual": "breakout",
      "voltage": "3.3V-5V",
      "pins": {
        "left": [
          { "id": "VCC", "label": "VCC (Logic)", "role": "power_vcc" },
          "GND",
          { "id": "PWMA", "label": "PWMA", "role": "pwm" },
          "AIN1",
          "AIN2",
          "STBY"
        ],
        "right": [
          { "id": "VM", "label": "VM (Motor 9V)", "role": "power_vin", "voltage": "9V" },
          "AO1",
          "AO2"
        ]
      }
    }
  ],
  "wires": [
    { "from": "stm32.3V3", "to": "driver.VCC", "groups": ["Power"] },
    { "from": "stm32.GND", "to": "driver.GND", "groups": ["Power"] },
    { "from": "stm32.PA8", "to": "driver.PWMA", "groups": ["Motor A"] },
    { "from": "stm32.PB6", "to": "driver.AIN1", "groups": ["Motor A"] },
    { "from": "stm32.PB7", "to": "driver.AIN2", "groups": ["Motor A"] },
    { "from": "stm32.3V3", "to": "driver.STBY", "groups": ["Motor A"] }
  ]
}
```

### Tips for AI Agents
- **Use string shorthands** whenever pin names are standard (`"3V3"`, `"5V"`, `"GND"`, `"SDA"`, `"SCL"`, `"GPIO21"`) — it saves tokens and auto-infers roles.
- **Use object pins** when you want an explicit `role`, `voltage`, `row` (breadboard row label like `"Row 12"`), `unused: true`, or `note`.
- **Omit `pins` completely** on standard discrete parts (`resistor`, `led`, `capacitor`, `diode`, `battery`, `psu`, `button`, `transistor`, `mosfet`, `regulator`, `buzzer`, `potentiometer`, `servo`) — JumperBench auto-populates their standard terminals!
- **Choose a physical silhouette** with `visual`: `"auto"` (default — matches board name automatically), `"esp32-s3"`, `"esp32-devkit"`, `"seeed-xiao"`, `"arduino-uno"`, `"arduino-nano"`, `"rpi-pico"`, `"display"`, `"breakout"`, `"breadboard-rail"`, or `"generic"`.

---

## Method 2: Adding Any Custom Board Manually in the UI (Zero Code)

You can build or customize any board directly in the browser without touching JSON or spending AI tokens:

1. **Create the board:** Click **`+ Add Part`** in the top bar → select the **`Custom Module`** tab (or start from any board preset under **`Boards & MCUs`**).
2. **Configure board metadata:** Click the **`✎`** button on the board (or double-click / right-click the board body) to:
   - Rename the board & subtitle
   - Change **Component Type** (`MCU / Dev Board`, `Sensor Breakout`, `Display`, `Generic Module`, etc.)
   - Pick a **Physical Board Silhouette**
   - Set operating **Voltage** (e.g. `3.3V`, `5V`, `3.3V-5V`) or **Value** (e.g. `220Ω`, `100µF`)
   - Custom logical boards can use **`⇄ Flip Left / Right Pins`**. Physical catalog boards and fixed multi-pin parts retain their pin order. Supported polarized two-terminal parts instead offer polarity orientation swap, preserving terminal IDs and attached wires while moving the markings.
3. **Add, edit, or move pins:**
   - Inside **`✎ Edit Part`**, add new pins to **Left**, **Right**, **Top**, or **Bottom**, or delete unused ones.
   - **Right-click any pin hole** directly on the canvas to rename it, switch its electrical category (`power_5v`, `power_3v3`, `gnd`, `i2c_sda`, `spi_mosi`, `pwm`, `gpio`, etc.), mark it `Unused / NC`, or add a note. Safety guardrails re-evaluate live!
4. **Wire & save:**
   - Click any pin hole → click another pin hole to route a jumper wire.
   - Click **`Export JSON`** to save your custom board/circuit for reuse or sharing, or **`Export SVG`** for documentation.

---

## Method 3: Adding a New Physical PCB Silhouette or Component in Code

If you want a **brand-new physical board outline** (such as a Teensy 4.1, Raspberry Pi Zero, or custom shield with exact connectors, silkscreen, and mounting holes) or a **new frameless electronic symbol**, use the open registries in `@jumperbench/core`.

### Register a Custom Physical Board Silhouette

Create or edit a file in `packages/core/src/silhouettes/` (and import it in `packages/core/src/silhouettes/index.ts`), or call `registerBoardSilhouette()` at startup:

```ts
import { registerBoardSilhouette } from "@jumperbench/core";

registerBoardSilhouette({
  id: "teensy-41",
  label: "Teensy 4.1 (Green PCB + Micro-USB + SD)",
  priority: 85,
  // Auto-detect whenever a board's name/subtitle mentions "teensy"
  match: (_board, searchText) => /teensy/i.test(searchText),
  style: () => ({
    darkSurface: true,
    headerText: "#ECFDF5",
    badgeBg: "rgba(255,255,255,0.18)",
    badgeText: "#FFFFFF",
    pinLabelColor: "#F0FDF4",
  }),
  render: (pb) => {
    const { x, y, width, height } = pb.rect;
    return [
      // Green PCB body
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="5" fill="#065F46" stroke="#10B981" stroke-width="2" />`,
      // Micro-USB port centered at top
      `<rect x="${x + width / 2 - 14}" y="${y - 5}" width="28" height="12" rx="2" fill="#CBD5E1" stroke="#475569" stroke-width="1.2" />`,
      // microSD cage at bottom
      `<rect x="${x + width / 2 - 18}" y="${y + height - 26}" width="36" height="22" rx="2" fill="#94A3B8" stroke="#475569" stroke-width="1.2" />`,
    ].join("");
  },
});
```

Once registered:
- It automatically appears in **`✎ Edit Part → Physical Board Silhouette`**.
- Any JSON spec with `"name": "Teensy 4.1"` or `"visual": "teensy-41"` renders with your custom PCB artwork in both the interactive UI and static SVG exports.

### Register a Custom Electronic Component

```ts
import { registerComponent } from "@jumperbench/core";

registerComponent({
  kind: "inductor",
  label: "Inductor / Coil",
  frameless: true, // Renders box-free directly on the grid!
  defaultPins: { left: ["A"], right: ["B"] },
  renderGlyph: (pb) => {
    const { x, y, width, height } = pb.rect;
    const cy = y + height / 2;
    const cx = x + width / 2;
    return `<path d="M ${x + 10} ${cy} H ${cx - 24} Q ${cx - 16} ${cy - 16} ${cx - 8} ${cy} Q ${cx} ${cy - 16} ${cx + 8} ${cy} Q ${cx + 16} ${cy - 16} ${cx + 24} ${cy} H ${x + width - 10}" fill="none" stroke="#B45309" stroke-width="3" stroke-linecap="round" />`;
  },
  templates: [
    {
      templateId: "inductor-100uh",
      category: "passive",
      label: "Inductor (100µH)",
      shortDesc: "Wire-wound coil",
      defaultValue: "100µH",
      spec: { name: "Inductor", kind: "inductor", value: "100µH" },
    },
  ],
});
```

Once registered:
- It appears in **`+ Add Part`**, **`✎ Edit Part → Component Type`**, and the MCP `get_jumperbench_reference` tool.
- AI specs can omit `pins` (`{ "id": "l1", "kind": "inductor", "value": "100µH" }`) and JumperBench auto-populates `A` and `B`.

---

## Method 4: Adding a Built-In Manufacturer Board or Module

Use the [module starter](../packages/core/src/parts/examples/module.example.ts) or
[board starter](../packages/core/src/parts/examples/board.example.ts). A typed
`BoardDatabaseEntry` contains the manufacturer-scoped ID, exact model/revision,
ready-to-use pinout, profile and optional electrical/firmware metadata.

Register it through a `PartPackage` in `parts/extensions.ts`. For maintenance of the
existing built-in collection, model records are under `parts/boards/` and their
manifest is `parts/boards/index.ts`.

The database record is enough for a one-line circuit spec:

```json
{ "id": "sensor", "template": "manufacturer/model-revision" }
```

The same record supplies Add Part, Quick Add, MCP discovery, pinout information and
metadata-driven electrical checks. Exact custom artwork is optional; use a built-in
`visual`, or include a silhouette in the package. Preserve existing IDs and add a
new model/revision record for incompatible pinouts.

### Official `PartCategory` Standard (For Built-In & Registered Templates)

When adding a `ComponentTemplate` in a family definition (or via `registerComponent()`), use one of the **9 canonical `PartCategory` values** defined in `@jumperbench/core` (optional for AI/custom JSON specs, where category is inferred automatically from `kind`):

| `PartCategory` | UI Tab | What Belongs Here |
| :--- | :--- | :--- |
| `mcu` | **MCUs** | Microcontrollers, SoCs & dev boards (`ESP32`, `Arduino`, `Pico`, `STM32`, `Teensy`) |
| `sensor` | **Sensors** | Input sensors (`BME280`, `MPU-6050`, `HC-SR04`, `DHT22`, `PIR`, `GPS`, encoders) |
| `display` | **Displays** | Visual outputs (`SSD1306 OLED`, `ST7789 TFT`, `16×2 LCD`, `e-Paper`, `NeoPixel`) |
| `actuator` | **Actuators** | Motion, sound & load drivers (`L298N`, `TB6612`, `Relays`, `Servos`, `Motors`, `Buzzers`, `Solenoids`) |
| `module` | **Modules** | Comms, storage & helper breakouts (`LoRa`, `CAN/RS485`, `microSD`, `RTC`, `Level Shifters`, `I2C Mux`) |
| `passive` | **Passives** | Non-amplifying / mechanical parts (`Resistors`, `Capacitors`, `Inductors`, `Potentiometers`, `Buttons`, `Switches`) |
| `active` | **Active** | Discrete semiconductors & raw ICs (`LEDs`, `Diodes`, `Transistors`, `MOSFETs`, `Optocouplers`, `Op-Amps`) |
| `power` | **Power** | Sources, charging & conditioning (`Batteries`, `Solar / MPPT / TP4056`, `Bench PSUs`, `Buck/Boost/LDO`, `Power Rails`, `Fuses`) |
| `connector` | **Connectors** | Interconnects (`Pin Headers`, `JST`, `Qwiic`, `XT60`, `USB-C Breakouts`, `Screw Terminals`) |

> **Note:** The Catalog UI automatically shows only categories that contain at least one registered template, so niche categories like `module` or `connector` appear seamlessly as soon as parts are added to them.

---

## Component icons

The catalog, Quick Add, inspector, Parts list and guided Build headings all use
`getPartIcon()`. Standard icons use a 24×24 drawing grid and a consistent outline
stroke. Component rows render at 16px, detail headings at 18px, and category tabs
at 12px. Icons inherit the interface color and accompany a visible component name.

Declare a standard glyph in the component's own definition:

```ts
import { PART_ICONS } from "../iconCatalog.js";

// Within the component definition:
icon: PART_ICONS.sensor,
```

An `icon` may also be a function of the component's metadata. For example, the
built-in BJT selects the NPN or PNP glyph from `props.polarity`. Developer-supplied
`{ viewBox?, paths }` icons and manufacturer-model definition overrides remain
supported. New component families need no changes to the UI icon renderer.

The lookup order is an explicit standard `iconId`, the effective registered
component/model icon, its category default, then the neutral module icon. Unknown
future icon IDs are preserved and use the normal type fallback. No function is
guessed from a component's name.

The custom-board builder and inspector offer **Component icon**, with
**Automatic (component type)** as the default. A custom board with unspecified
function uses the module icon; choose a sensor, supply or another standard glyph
when appropriate. The optional `iconId` is saved with the board, retained in My
Library and JSON import/export, and can be cleared to restore Automatic. This is
presentation metadata: choosing a supply icon does not turn a module into a power
source or alter its pins, electrical properties or simulation.

## Stateful electrical models

A component's own registered `simulation.runtime` may provide `initialState`,
`advance` and `nextEventSeconds`. State is bounded finite JSON stored under
`SimulationInputState.runtimeStates[boardId]`. `advance` receives the previous
solved electrical point, elapsed seconds and absolute scenario time. Solver
iterations only read state; they must never advance timers, count edges or replay
commands. Zero-time settling can observe a changed input without consuming time.
`nextEventSeconds` returns a positive relative interval to a state boundary.

Provide `validateCommands` when exposing runtime commands. Components without this
interface reject commands; autonomous models can still respond to their wired
inputs and declared properties. Device command arrays retain order at the same
instant. The supplied GPIO, converters and controls must consume power from their
actual input terminals, with dependent output sources marked `primary:false`.

For controlled outputs, `power.dependentSources` declares live output/return
boundaries and their actual upstream supply/return; these never become primary
sources. `power.liveConnections` declares enabled sink/contact conduction for the
live supply graph. Both receive solved voltages and explicit terminal connectivity.
Neither should be placed in permanent copper `connections` or static short paths.
Power-profile overrides suppress the default functional capabilities. Nominal
planning marks state-dependent output demand incomplete; live source watts and
timed scenarios calculate the connected operating point.

Custom board system profiles can declare `charger`, `protection`, `management`
and `signalDomains` through the same strict schema used by stock models. A signal
domain is `{supplyPinId,returnPinId,pinIds:[...]}`: its host HIGH voltage follows
the supplied rail. Unknown or conflicting supplies never become a known zero.
See [power management](power-management-models.md), [charging](charging-and-protection-models.md)
and [behavior programs](behavior-programs.md) for examples.

Existing explicit power profiles remain overrides when a catalog's default model
changes. To use a new stock functional model, select **Electrical power profile →
Profile behavior → Use component default**, then **Apply power profile**. The app
preserves saved manual profiles instead of silently replacing them.

## See Also

- [Wiring Spec & MCP Reference](./spec-reference.md)
- [Contributing Guide](../CONTRIBUTING.md)
