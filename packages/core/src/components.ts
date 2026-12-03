import type { PositionedBoard } from "./layout.js";
import type { ThemeMode } from "./presets.js";
import type { BoardKind, BoardSpec, PinRole } from "./schema.js";

export interface ComponentTemplate {
  templateId: string;
  category: "power" | "passive" | "active" | "board";
  label: string;
  shortDesc: string;
  defaultValue?: string;
  spec: Omit<BoardSpec, "id">;
}

export interface CustomComponentDefinition {
  kind: string;
  label: string;
  frameless?: boolean;
  defaultPins?: BoardSpec["pins"];
  renderGlyph?: (pb: PositionedBoard, theme: ThemeMode) => string;
  templates?: ComponentTemplate[];
}

export const BUILTIN_BOARD_KIND_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "mcu", label: "MCU / Dev Board" },
  { value: "sensor", label: "Sensor Breakout" },
  { value: "display", label: "Display / Screen" },
  { value: "module", label: "Generic Module" },
  { value: "rail", label: "Breadboard Power Rail" },
  { value: "battery", label: "Battery" },
  { value: "psu", label: "Power Supply (PSU)" },
  { value: "regulator", label: "Voltage Regulator" },
  { value: "resistor", label: "Resistor" },
  { value: "led", label: "LED" },
  { value: "capacitor", label: "Capacitor" },
  { value: "diode", label: "Diode" },
  { value: "transistor", label: "Transistor (BJT)" },
  { value: "mosfet", label: "MOSFET" },
  { value: "button", label: "Push Button / Switch" },
  { value: "buzzer", label: "Buzzer" },
  { value: "potentiometer", label: "Potentiometer" },
  { value: "servo", label: "Servo / Motor" },
  { value: "actuator", label: "Actuator / Relay" },
];

const CUSTOM_COMPONENTS = new Map<string, CustomComponentDefinition>();

/**
 * Registers a custom electronic component kind into the global open registry.
 * Automatically surfaces in BoardEditorModal, AddPartModal, default pins, and SVG rendering!
 */
export function registerComponent(def: CustomComponentDefinition): void {
  CUSTOM_COMPONENTS.set(def.kind, def);
  if (def.frameless) {
    FRAMELESS_COMPONENT_KINDS.add(def.kind);
  }
}

export function getCustomComponent(kind: string): CustomComponentDefinition | undefined {
  return CUSTOM_COMPONENTS.get(kind);
}

export function getComponentKindOptions(): Array<{ value: string; label: string }> {
  const seen = new Set(BUILTIN_BOARD_KIND_OPTIONS.map((o) => o.value));
  const extras = Array.from(CUSTOM_COMPONENTS.values())
    .filter((c) => !seen.has(c.kind))
    .map((c) => ({ value: c.kind, label: c.label }));
  return [...BUILTIN_BOARD_KIND_OPTIONS, ...extras];
}

export function getDefaultPinsForKind(kind: BoardKind): BoardSpec["pins"] | undefined {
  return CUSTOM_COMPONENTS.get(kind)?.defaultPins ?? DEFAULT_PINS_BY_KIND[kind];
}

export function getAllComponentTemplates(): ComponentTemplate[] {
  const extraTemplates = Array.from(CUSTOM_COMPONENTS.values()).flatMap(
    (c) => c.templates ?? [],
  );
  return [...COMPONENT_TEMPLATES, ...extraTemplates];
}

export const FRAMELESS_COMPONENT_KINDS = new Set<BoardKind>([
  "resistor",
  "led",
  "capacitor",
  "diode",
  "transistor",
  "mosfet",
  "button",
  "buzzer",
  "potentiometer",
  "battery",
  "regulator",
]);

export const COMPACT_COMPONENT_KINDS = FRAMELESS_COMPONENT_KINDS;

export function isCompactComponentKind(kind: BoardKind): boolean {
  return FRAMELESS_COMPONENT_KINDS.has(kind);
}

export function isFramelessComponentKind(kind: BoardKind): boolean {
  return FRAMELESS_COMPONENT_KINDS.has(kind);
}

/**
 * Default pin layouts automatically applied when an AI omits `pins` on standard
 * discrete parts or power sources (cuts AI token usage by ~70% for parts!).
 */
export const DEFAULT_PINS_BY_KIND: Partial<Record<BoardKind, BoardSpec["pins"]>> = {
  resistor: {
    left: [{ id: "A", label: "1", role: "other" }],
    right: [{ id: "B", label: "2", role: "other" }],
  },
  led: {
    bottom: [
      { id: "A", label: "+", role: "other", note: "Anode (long leg)" },
      { id: "K", label: "-", role: "other", note: "Cathode (short leg / flat rim)" },
    ],
  },
  capacitor: {
    left: [{ id: "POS", label: "+", role: "other" }],
    right: [{ id: "NEG", label: "-", role: "other" }],
  },
  diode: {
    left: [{ id: "A", label: "A", role: "other" }],
    right: [{ id: "K", label: "K", role: "other" }],
  },
  button: {
    left: [{ id: "A", label: "1", role: "gpio" }],
    right: [{ id: "B", label: "2", role: "gpio" }],
  },
  buzzer: {
    left: [
      { id: "POS", label: "+", role: "gpio" },
      { id: "NEG", label: "-", role: "gnd" },
    ],
  },
  transistor: {
    left: [{ id: "B", label: "B", role: "gpio" }],
    right: [
      { id: "C", label: "C", role: "other" },
      { id: "E", label: "E", role: "other" },
    ],
  },
  mosfet: {
    left: [{ id: "G", label: "G", role: "gpio" }],
    right: [
      { id: "D", label: "D", role: "other" },
      { id: "S", label: "S", role: "other" },
    ],
  },
  potentiometer: {
    left: [
      { id: "VCC", label: "VCC", role: "power_vcc" },
      { id: "OUT", label: "OUT", role: "analog" },
      { id: "GND", label: "GND", role: "gnd" },
    ],
  },
  battery: {
    left: [{ id: "NEG", label: "-", role: "gnd" }],
    right: [{ id: "POS", label: "+", role: "power_vin" }],
  },
  psu: {
    right: [
      { id: "V5", label: "+5V", role: "power_5v" },
      { id: "GND", label: "GND", role: "gnd" },
    ],
  },
  regulator: {
    left: [
      { id: "IN", label: "IN", role: "power_vin" },
      { id: "GND", label: "GND", role: "gnd" },
    ],
    right: [{ id: "OUT", label: "OUT", role: "power_3v3" }],
  },
  servo: {
    left: [
      { id: "VCC", label: "VCC", role: "power_5v" },
      { id: "GND", label: "GND", role: "gnd" },
      { id: "SIG", label: "PWM", role: "pwm" },
    ],
  },
};

/**
 * Standard 4-band resistor color mapping (EIA color code).
 */
const DIGIT_COLORS = [
  "#18181B", // 0 Black
  "#7C2D12", // 1 Brown
  "#DC2626", // 2 Red
  "#EA580C", // 3 Orange
  "#EAB308", // 4 Yellow
  "#16A34A", // 5 Green
  "#2563EB", // 6 Blue
  "#9333EA", // 7 Violet
  "#64748B", // 8 Grey
  "#F8FAFC", // 9 White
] as const;

const MULTIPLIER_COLORS: Record<number, string> = {
  [-2]: "#CBD5E1", // Silver (0.01)
  [-1]: "#D97706", // Gold (0.1)
  0: "#18181B",
  1: "#7C2D12",
  2: "#DC2626",
  3: "#EA580C",
  4: "#EAB308",
  5: "#16A34A",
  6: "#2563EB",
  7: "#9333EA",
};

/**
 * Parses a human resistor string like "220Ω", "330R", "4.7k", "10kΩ", "1M" into
 * 4 standard resistor band hex colors `[d1, d2, mult, tolerance(gold)]`.
 */
export function parseResistorColorBands(
  rawValue: string | undefined,
): [string, string, string, string] | null {
  if (!rawValue) return null;
  const cleaned = rawValue.trim().replace(/ohms?|Ω|ω/gi, "").trim();
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*([kKmMrR]?)$/);
  if (!match || !match[1]) return null;

  let ohms = Number(match[1]);
  const unit = (match[2] ?? "").toUpperCase();
  if (unit === "K") ohms *= 1_000;
  else if (unit === "M") ohms *= 1_000_000;

  if (!Number.isFinite(ohms) || ohms <= 0) return null;

  let exp = Math.floor(Math.log10(ohms)) - 1;
  let sig = Math.round(ohms / Math.pow(10, exp));
  if (sig >= 100) {
    sig = Math.round(sig / 10);
    exp += 1;
  }
  if (sig < 10) {
    sig *= 10;
    exp -= 1;
  }

  const d1 = Math.floor(sig / 10);
  const d2 = sig % 10;
  const c1 = DIGIT_COLORS[d1];
  const c2 = DIGIT_COLORS[d2];
  const cm = MULTIPLIER_COLORS[exp];
  if (!c1 || !c2 || !cm) return null;

  return [c1, c2, cm, "#D97706"]; // Gold 5% tolerance band
}

export interface PinRoleOption {
  value: PinRole;
  label: string;
  group: "Power" | "Bus" | "Signal";
}

export const PIN_ROLE_OPTIONS: readonly PinRoleOption[] = [
  { value: "power_5v", label: "5V Power", group: "Power" },
  { value: "power_3v3", label: "3.3V Power", group: "Power" },
  { value: "power_vin", label: "VIN / Supply", group: "Power" },
  { value: "power_vcc", label: "VCC / Power", group: "Power" },
  { value: "gnd", label: "GND (Ground)", group: "Power" },
  { value: "i2c_sda", label: "I2C SDA", group: "Bus" },
  { value: "i2c_scl", label: "I2C SCL", group: "Bus" },
  { value: "spi_mosi", label: "SPI MOSI", group: "Bus" },
  { value: "spi_miso", label: "SPI MISO", group: "Bus" },
  { value: "spi_sck", label: "SPI SCK / CLK", group: "Bus" },
  { value: "spi_cs", label: "SPI CS / SS", group: "Bus" },
  { value: "uart_tx", label: "UART TX", group: "Bus" },
  { value: "uart_rx", label: "UART RX", group: "Bus" },
  { value: "gpio", label: "GPIO / Digital", group: "Signal" },
  { value: "pwm", label: "PWM", group: "Signal" },
  { value: "analog", label: "Analog / ADC", group: "Signal" },
  { value: "other", label: "Other / Passive", group: "Signal" },
] as const;

/**
 * Built-in catalog of ready-to-drop power sources, discrete components, and common boards.
 * Used both by the UI "+ Add Part" palette and MCP discoverability tools.
 */
export const COMPONENT_TEMPLATES: readonly ComponentTemplate[] = [
  // Power Sources
  {
    templateId: "battery-9v",
    category: "power",
    label: "9V Battery",
    shortDesc: "9V block with top snap terminals (+ / -)",
    defaultValue: "9V",
    spec: {
      name: "9V Battery",
      kind: "battery",
      voltage: "9V",
      value: "9V",
      pins: {
        top: [
          { id: "POS", label: "+", role: "power_vin", voltage: "9V" },
          { id: "NEG", label: "-", role: "gnd" },
        ],
      },
    },
  },
  {
    templateId: "battery-lipo",
    category: "power",
    label: "3.7V 18650 / LiPo",
    shortDesc: "Cylindrical cell (- left, + right)",
    defaultValue: "3.7V",
    spec: {
      name: "18650 Cell",
      kind: "battery",
      voltage: "3.7V",
      value: "3.7V",
      pins: {
        left: [{ id: "NEG", label: "-", role: "gnd" }],
        right: [{ id: "POS", label: "+", role: "power_vin", voltage: "3.7V" }],
      },
    },
  },
  {
    templateId: "psu-5v",
    category: "power",
    label: "5V Power Supply",
    shortDesc: "Bench PSU / 5V 2A adapter",
    defaultValue: "5V 2A",
    spec: {
      name: "5V Power Supply",
      kind: "psu",
      voltage: "5V",
      value: "5V 2A",
      pins: {
        right: [
          { id: "V5", label: "+5V", role: "power_5v", voltage: "5V" },
          { id: "GND", label: "GND", role: "gnd" },
        ],
      },
    },
  },
  {
    templateId: "regulator-3v3",
    category: "power",
    label: "3.3V Regulator",
    shortDesc: "AMS1117 / LDO step-down",
    defaultValue: "3.3V",
    spec: {
      name: "AMS1117 3.3V",
      kind: "regulator",
      voltage: "3.3V",
      value: "3.3V LDO",
      pins: {
        left: [
          { id: "IN", label: "VIN", role: "power_vin" },
          { id: "GND", label: "GND", role: "gnd" },
        ],
        right: [{ id: "OUT", label: "3V3", role: "power_3v3", voltage: "3.3V" }],
      },
    },
  },
  {
    templateId: "rail-bus",
    category: "power",
    label: "Breadboard Rail",
    shortDesc: "Shared + / GND power bus",
    defaultValue: "3.3V",
    spec: {
      name: "Breadboard Rail",
      subtitle: "Shared Power Bus",
      kind: "rail",
      voltage: "3.3V",
      pins: {
        left: [
          { id: "V_IN", label: "+3.3V", role: "power_3v3" },
          { id: "G_IN", label: "GND", role: "gnd" },
        ],
        right: [
          { id: "V_1", label: "+3.3V", role: "power_3v3" },
          { id: "G_1", label: "GND", role: "gnd" },
          { id: "V_2", label: "+3.3V", role: "power_3v3" },
          { id: "G_2", label: "GND", role: "gnd" },
        ],
      },
    },
  },

  // Passive & 2-pin parts
  {
    templateId: "resistor-220",
    category: "passive",
    label: "Resistor (220Ω)",
    shortDesc: "LED current-limiting resistor",
    defaultValue: "220Ω",
    spec: {
      name: "Resistor",
      kind: "resistor",
      value: "220Ω",
      pins: {
        left: [{ id: "A", label: "1", role: "other" }],
        right: [{ id: "B", label: "2", role: "other" }],
      },
    },
  },
  {
    templateId: "resistor-10k",
    category: "passive",
    label: "Resistor (10kΩ)",
    shortDesc: "Pull-up / pull-down resistor",
    defaultValue: "10kΩ",
    spec: {
      name: "Resistor",
      kind: "resistor",
      value: "10kΩ",
      pins: {
        left: [{ id: "A", label: "1", role: "other" }],
        right: [{ id: "B", label: "2", role: "other" }],
      },
    },
  },
  {
    templateId: "capacitor-100uf",
    category: "passive",
    label: "Capacitor (100µF)",
    shortDesc: "Electrolytic decoupling cap",
    defaultValue: "100µF",
    spec: {
      name: "Capacitor",
      kind: "capacitor",
      value: "100µF",
      polarized: true,
      pins: {
        left: [{ id: "POS", label: "+", role: "other", note: "Long leg (+)" }],
        right: [{ id: "NEG", label: "-", role: "other", note: "Striped side (-)" }],
      },
    },
  },
  {
    templateId: "diode-1n4007",
    category: "passive",
    label: "Diode (1N4007)",
    shortDesc: "Rectifier / flyback diode",
    defaultValue: "1N4007",
    spec: {
      name: "Diode",
      kind: "diode",
      value: "1N4007",
      polarized: true,
      pins: {
        left: [{ id: "A", label: "A (+)", role: "other", note: "Anode" }],
        right: [{ id: "K", label: "K (-)", role: "other", note: "Cathode (silver stripe)" }],
      },
    },
  },
  {
    templateId: "led-red",
    category: "passive",
    label: "LED (5mm)",
    shortDesc: "Upright 5mm LED — supports any color",
    defaultValue: "Red",
    spec: {
      name: "Status LED",
      kind: "led",
      value: "Red",
      polarized: true,
      pins: {
        bottom: [
          { id: "A", label: "+ (A)", role: "other", note: "Anode (long leg)" },
          { id: "K", label: "- (K)", role: "other", note: "Cathode (short leg / flat rim)" },
        ],
      },
    },
  },
  {
    templateId: "button-tactile",
    category: "passive",
    label: "Push Button",
    shortDesc: "Momentary tactile switch",
    defaultValue: "NO",
    spec: {
      name: "Push Button",
      kind: "button",
      value: "Tactile",
      pins: {
        left: [{ id: "A", label: "1", role: "gpio" }],
        right: [{ id: "B", label: "2", role: "gpio" }],
      },
    },
  },

  // Active & 3-pin parts
  {
    templateId: "transistor-npn",
    category: "active",
    label: "NPN Transistor",
    shortDesc: "2N2222 / BC547 switch (B/C/E)",
    defaultValue: "2N2222",
    spec: {
      name: "NPN Transistor",
      kind: "transistor",
      value: "2N2222",
      pins: {
        left: [{ id: "B", label: "B", role: "gpio", note: "Base" }],
        right: [
          { id: "C", label: "C", role: "other", note: "Collector" },
          { id: "E", label: "E", role: "other", note: "Emitter" },
        ],
      },
    },
  },
  {
    templateId: "mosfet-n",
    category: "active",
    label: "N-Ch MOSFET",
    shortDesc: "Logic-level driver (G/D/S)",
    defaultValue: "IRLZ44N",
    spec: {
      name: "N-MOSFET",
      kind: "mosfet",
      value: "IRLZ44N",
      pins: {
        left: [{ id: "G", label: "G", role: "gpio", note: "Gate" }],
        right: [
          { id: "D", label: "D", role: "other", note: "Drain" },
          { id: "S", label: "S", role: "other", note: "Source" },
        ],
      },
    },
  },
  {
    templateId: "potentiometer-10k",
    category: "active",
    label: "Potentiometer",
    shortDesc: "10kΩ rotary analog dial",
    defaultValue: "10kΩ",
    spec: {
      name: "Potentiometer",
      kind: "potentiometer",
      value: "10kΩ",
      pins: {
        left: [
          { id: "VCC", label: "VCC", role: "power_vcc" },
          { id: "OUT", label: "WIPER", role: "analog" },
          { id: "GND", label: "GND", role: "gnd" },
        ],
      },
    },
  },
  {
    templateId: "buzzer",
    category: "active",
    label: "Active Buzzer",
    shortDesc: "Piezo / 5V-3.3V buzzer",
    defaultValue: "5V",
    spec: {
      name: "Buzzer",
      kind: "buzzer",
      value: "Active",
      polarized: true,
      pins: {
        left: [
          { id: "POS", label: "+", role: "gpio" },
          { id: "NEG", label: "-", role: "gnd" },
        ],
      },
    },
  },
  {
    templateId: "servo-sg90",
    category: "active",
    label: "SG90 Servo",
    shortDesc: "5V PWM micro servo",
    defaultValue: "5V PWM",
    spec: {
      name: "SG90 Servo",
      kind: "servo",
      voltage: "5V",
      value: "PWM",
      pins: {
        left: [
          { id: "VCC", label: "VCC (Red)", role: "power_5v", voltage: "5V" },
          { id: "GND", label: "GND (Brown)", role: "gnd" },
          { id: "SIG", label: "PWM (Orange)", role: "pwm" },
        ],
      },
    },
  },

  // Boards & Modules
  {
    templateId: "mcu-esp32-s3",
    category: "board",
    label: "ESP32-S3 DevKitC",
    shortDesc: "WROOM-1, dual USB-C, 3.3V",
    spec: {
      name: "ESP32-S3 WROOM-1",
      subtitle: "Dual USB-C · 3.3V",
      kind: "mcu",
      visual: "esp32-s3",
      voltage: "3.3V",
      pins: {
        left: [
          { id: "3V3", label: "3V3", role: "power_3v3" },
          { id: "GND_L", label: "GND", role: "gnd" },
          { id: "GPIO4", label: "GPIO4", role: "gpio" },
          { id: "GPIO5", label: "GPIO5", role: "gpio" },
          { id: "GPIO6", label: "GPIO6", role: "gpio" },
        ],
        right: [
          { id: "5V", label: "5V", role: "power_5v" },
          { id: "GND", label: "GND", role: "gnd" },
          { id: "GPIO8", label: "GPIO8", aliases: ["SDA"] },
          { id: "GPIO9", label: "GPIO9", aliases: ["SCL"] },
          { id: "GPIO11", label: "GPIO11", aliases: ["MOSI"] },
          { id: "GPIO12", label: "GPIO12", aliases: ["SCK"] },
        ],
      },
    },
  },
  {
    templateId: "mcu-seeed-xiao",
    category: "board",
    label: "Seeed XIAO",
    shortDesc: "Thumb-sized USB-C castellated MCU",
    spec: {
      name: "Seeed XIAO ESP32-S3",
      subtitle: "3.3V Compact MCU",
      kind: "mcu",
      visual: "seeed-xiao",
      voltage: "3.3V",
      pins: {
        left: [
          { id: "D0", label: "D0 / A0", role: "analog" },
          { id: "D1", label: "D1 / A1", role: "analog" },
          { id: "D2", label: "D2", role: "gpio" },
          { id: "D4", label: "D4 (SDA)", role: "i2c_sda" },
          { id: "D5", label: "D5 (SCL)", role: "i2c_scl" },
        ],
        right: [
          { id: "5V", label: "5V", role: "power_5v" },
          { id: "GND", label: "GND", role: "gnd" },
          { id: "3V3", label: "3V3", role: "power_3v3" },
          { id: "D10", label: "D10 (MOSI)", role: "spi_mosi" },
          { id: "D8", label: "D8 (SCK)", role: "spi_sck" },
        ],
      },
    },
  },
  {
    templateId: "mcu-esp32",
    category: "board",
    label: "ESP32 DevKit V1",
    shortDesc: "WROOM-32, 3.3V Wi-Fi / BLE MCU",
    spec: {
      name: "ESP32 DevKit V1",
      subtitle: "3.3V Logic MCU",
      kind: "mcu",
      visual: "esp32-devkit",
      voltage: "3.3V",
      pins: {
        right: [
          { id: "3V3", label: "3V3", role: "power_3v3" },
          { id: "GND", label: "GND", role: "gnd" },
          { id: "GPIO21", label: "GPIO21", aliases: ["SDA"] },
          { id: "GPIO22", label: "GPIO22", aliases: ["SCL"] },
          { id: "GPIO23", label: "GPIO23", aliases: ["MOSI"] },
          { id: "GPIO18", label: "GPIO18", aliases: ["SCK"] },
          { id: "GPIO5", label: "GPIO5", aliases: ["CS"] },
        ],
      },
    },
  },
  {
    templateId: "mcu-uno",
    category: "board",
    label: "Arduino Uno",
    shortDesc: "5V ATmega328P MCU",
    spec: {
      name: "Arduino Uno",
      subtitle: "5V Logic MCU",
      kind: "mcu",
      visual: "arduino-uno",
      voltage: "5V",
      pins: {
        left: [
          { id: "VIN", label: "VIN", role: "power_vin" },
          { id: "5V", label: "5V", role: "power_5v" },
          { id: "3V3", label: "3.3V", role: "power_3v3" },
          { id: "GND", label: "GND", role: "gnd" },
          { id: "A4", label: "A4 (SDA)", role: "i2c_sda" },
          { id: "A5", label: "A5 (SCL)", role: "i2c_scl" },
        ],
        right: [
          { id: "D2", label: "D2", role: "gpio" },
          { id: "D3", label: "D3 (PWM)", role: "pwm" },
          { id: "D9", label: "D9 (PWM)", role: "pwm" },
          { id: "D13", label: "D13", role: "gpio" },
        ],
      },
    },
  },
  {
    templateId: "mcu-nano",
    category: "board",
    label: "Arduino Nano",
    shortDesc: "Compact 5V breadboard strip MCU",
    spec: {
      name: "Arduino Nano",
      subtitle: "5V Compact MCU",
      kind: "mcu",
      visual: "arduino-nano",
      voltage: "5V",
      pins: {
        left: [
          { id: "D12", label: "D12", role: "spi_miso" },
          { id: "D11", label: "D11", role: "spi_mosi" },
          { id: "D10", label: "D10", role: "spi_cs" },
          { id: "GND", label: "GND", role: "gnd" },
        ],
        right: [
          { id: "VIN", label: "VIN", role: "power_vin" },
          { id: "5V", label: "5V", role: "power_5v" },
          { id: "A4", label: "A4 (SDA)", role: "i2c_sda" },
          { id: "A5", label: "A5 (SCL)", role: "i2c_scl" },
        ],
      },
    },
  },
  {
    templateId: "mcu-pico",
    category: "board",
    label: "Raspberry Pi Pico",
    shortDesc: "RP2040 green castellated 3.3V MCU",
    spec: {
      name: "Raspberry Pi Pico",
      subtitle: "RP2040 · 3.3V",
      kind: "mcu",
      visual: "rpi-pico",
      voltage: "3.3V",
      pins: {
        left: [
          { id: "GP0", label: "GP0 (TX)", role: "uart_tx" },
          { id: "GP1", label: "GP1 (RX)", role: "uart_rx" },
          { id: "GND_L", label: "GND", role: "gnd" },
          { id: "GP4", label: "GP4 (SDA)", role: "i2c_sda" },
          { id: "GP5", label: "GP5 (SCL)", role: "i2c_scl" },
        ],
        right: [
          { id: "VBUS", label: "VBUS (5V)", role: "power_5v" },
          { id: "3V3", label: "3V3", role: "power_3v3" },
          { id: "GND", label: "GND", role: "gnd" },
          { id: "GP18", label: "GP18 (SCK)", role: "spi_sck" },
          { id: "GP19", label: "GP19 (MOSI)", role: "spi_mosi" },
        ],
      },
    },
  },
  {
    templateId: "sensor-i2c",
    category: "board",
    label: "I2C Sensor Module",
    shortDesc: "4-pin VCC/GND/SCL/SDA breakout",
    spec: {
      name: "I2C Sensor",
      subtitle: "Breakout Module",
      kind: "sensor",
      voltage: "3.3V-5V",
      pins: {
        left: [
          { id: "VCC", label: "VCC", role: "power_vcc" },
          { id: "GND", label: "GND", role: "gnd" },
          { id: "SCL", label: "SCL", role: "i2c_scl" },
          { id: "SDA", label: "SDA", role: "i2c_sda" },
        ],
      },
    },
  },
];
