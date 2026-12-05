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

## Current source organization

Built-in parts do **not** each have a separate file. Responsibilities are shared:

| Responsibility | Source |
| --- | --- |
| Catalog templates, defaults and terminals | `packages/core/src/components.ts` |
| Manufacturer pinouts and references | `packages/core/src/database/mcus.ts`, `modules.ts` |
| Discrete artwork | `packages/core/src/componentGlyphs.ts`, `physicalComponents.ts` |
| Board/module artwork | Grouped files under `packages/core/src/silhouettes/` |
| Properties and guides | `packages/core/src/componentSpecs.ts` |
| Terminal editing/swap policy | `packages/core/src/componentSettings.ts`, `circuitActions.ts` |
| Electrical behavior and warnings | `packages/core/src/simulate.ts`, `safety.ts` |

A variant using an existing kind/artwork can mostly be data. A new kind may need changes in several files. Registering artwork does not automatically provide simulation, hardware drivers or verified electrical behavior.

### Planned organization

Group each component family's definition, artwork, properties and terminal policy into a module and register it through the existing interfaces. Simulation and hardware support should remain optional. Migrate incrementally while preserving saved kind names, terminal IDs and existing circuits. This refactor is proposed; the source has not been reorganized yet.

### Adding a component today

1. For a custom board with existing artwork, use declarative JSON or the UI; no source change is required.
2. For a built-in board/module variant, add its database record and verify its physical pinout and power connectors.
3. For a new discrete kind, define its catalog/default terminals and artwork. Add properties/help where needed.
4. Define pin rearrangement rules. Fixed headers must not inherit arbitrary logical mirroring; polarity swaps must preserve terminal IDs and update markings.
5. Add simulation and safety behavior where supported. Verify terminal alignment, labels, saved-circuit compatibility and relevant electrical behavior.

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

## Method 4: Adding a Built-In Board to the Manufacturer Database

If you want a board or module (MCU, sensor, display, driver, relay) to ship as a first-class 1-line `template: "manufacturer/model"` across the UI, pinout sheets, electrical safety checks, Quick-Add search, and MCP `get_jumperbench_reference`, add **one typed record** under `packages/core/src/database/`:

- **Microcontrollers:** `packages/core/src/database/mcus.ts`
- **Sensors, Displays, Drivers & Actuators:** `packages/core/src/database/modules.ts`
- **Registry entry point:** `packages/core/src/boardDatabase.ts` (spreads all category arrays into `BOARD_DATABASE`)

### Minimal Example (`packages/core/src/database/modules.ts`)

```ts
{
  id: "bosch/bmp280-breakout",
  manufacturer: "Bosch Sensortec",
  model: "BMP280",
  revision: "Breakout",
  silkscreenModel: "BMP280",
  spec: {
    template: "bosch/bmp280-breakout",
    name: "BMP280 Pressure Sensor",
    subtitle: "I2C/SPI Barometer (3.3V)",
    kind: "sensor",
    visual: "breakout", // Built-in breakout art — no SVG code required!
    voltage: "3.3V",
    color: "#5B21B6",
    pins: {
      left: [
        pin("VCC", "VCC", { role: "power_3v3", voltage: "3.3V" }),
        pin("GND", "GND", { role: "gnd" }),
        pin("SCL", "SCL", { role: "i2c_scl", aliases: ["SCK"] }),
        pin("SDA", "SDA", { role: "i2c_sda", aliases: ["SDI", "MOSI"] }),
      ],
    },
  },
  profile: {
    id: "bosch/bmp280-breakout",
    name: "Bosch BMP280 Pressure Sensor",
    chip: "BMP280",
    logicVoltage: "3.3V",
    supplyRange: "1.8V–3.6V",
    summary: "Digital barometric pressure and temperature sensor over I2C or SPI.",
    notes: ["3.3V logic and power only (do not connect 5V directly unless using a regulator breakout)."],
    pins: [
      { keys: ["VCC"], maxVoltage: "3.6V", tags: [tag("3.3V", "power")] },
      { keys: ["GND"], tags: [tag("GND", "gnd")] },
      { keys: ["SCL", "SCK"], tags: [tag("I2C SCL", "i2c")] },
      { keys: ["SDA", "SDI"], tags: [tag("I2C SDA", "i2c")] },
    ],
  },
}
```

Once added (and optionally exposed as a template entry in `packages/core/src/components.ts`), it automatically works everywhere with zero UI, routing, or MCP server changes:
- 1-line AI specs: `{ "id": "baro", "template": "bosch/bmp280-breakout" }`
- Searchable right-click Quick-Add popover & `get_jumperbench_reference({ query: "bmp280" })`
- Interactive pinout sheet (`ⓘ`) and voltage/pin-constraint safety checks

### Official `PartCategory` Standard (For Built-In & Registered Templates)

When adding a `ComponentTemplate` in `packages/core/src/components.ts` (or via `registerComponent()`), use one of the **9 canonical `PartCategory` values** defined in `@jumperbench/core` (optional for AI/custom JSON specs, where category is inferred automatically from `kind`):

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

## See Also

- [Wiring Spec & MCP Reference](./spec-reference.md)
- [Contributing Guide](../CONTRIBUTING.md)
