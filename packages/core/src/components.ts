import type { PositionedBoard } from "./layout.js";
import type { ThemeMode } from "./presets.js";
import type { BoardKind, BoardSpec, PinRole } from "./schema.js";

/**
 * Canonical JumperBench Electronics Part Category Standard.
 * Covers low-voltage DC (and future AC) components across Catalog UI, Quick-Add, and MCP.
 */
export type PartCategory =
  | "mcu"
  | "sensor"
  | "display"
  | "actuator"
  | "module"
  | "passive"
  | "active"
  | "power"
  | "connector";

export interface PartCategoryMeta {
  id: PartCategory;
  label: string;
  description: string;
}

export const PART_CATEGORIES: ReadonlyArray<PartCategoryMeta> = [
  { id: "mcu", label: "MCUs", description: "Microcontrollers, SoCs & dev boards (ESP32, Arduino, Pico, STM32)" },
  { id: "sensor", label: "Sensors", description: "Environmental, motion, distance & input sensors" },
  { id: "display", label: "Displays", description: "OLED, TFT, LCD, e-Paper & LED matrix displays" },
  { id: "actuator", label: "Actuators", description: "Motor drivers, relays, servos, motors, buzzers & solenoids" },
  { id: "module", label: "Modules", description: "Comms (LoRa/CAN/RS485), storage (SD), RTC, level shifters & helper breakouts" },
  { id: "passive", label: "Passives", description: "Resistors, capacitors, inductors, potentiometers, buttons & switches" },
  { id: "active", label: "Active", description: "LEDs, diodes, transistors, MOSFETs, optocouplers & discrete ICs" },
  { id: "power", label: "Power", description: "Batteries, solar/MPPT chargers, bench PSUs, regulators & power rails" },
  { id: "connector", label: "Connectors", description: "Headers, JST, Qwiic, XT60, USB-C breakouts & screw terminals" },
];

const PART_CATEGORY_BY_ID = new Map<PartCategory, PartCategoryMeta>(
  PART_CATEGORIES.map((c) => [c.id, c]),
);

export function getPartCategoryLabel(category: PartCategory): string {
  return PART_CATEGORY_BY_ID.get(category)?.label ?? category;
}

/**
 * Resolves a canonical PartCategory from an explicit category (including legacy "board")
 * or infers it automatically from a board's `kind`.
 */
export function resolvePartCategory(
  category: PartCategory | "board" | undefined,
  kind?: string,
): PartCategory {
  if (category && category !== "board" && PART_CATEGORY_BY_ID.has(category)) {
    return category;
  }
  switch ((kind ?? "").toLowerCase()) {
    case "mcu":
      return "mcu";
    case "sensor":
      return "sensor";
    case "display":
      return "display";
    case "actuator":
    case "motor":
    case "servo":
    case "buzzer":
      return "actuator";
    case "resistor":
    case "capacitor":
    case "potentiometer":
    case "button":
    case "switch":
      return "passive";
    case "led":
    case "diode":
    case "transistor":
    case "mosfet":
      return "active";
    case "battery":
    case "psu":
    case "regulator":
    case "rail":
      return "power";
    case "connector":
      return "connector";
    default:
      return "module";
  }
}

export interface ComponentTemplate {
  templateId: string;
  /** Canonical electronics category ("board" accepted as legacy fallback for external plugins). */
  category: PartCategory | "board";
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
      { id: "VCC", label: "VCC", role: "power_vcc", aliases: ["CW", "1", "HIGH"] },
      { id: "OUT", label: "OUT", role: "analog", aliases: ["WIPER", "W", "2", "MID"] },
      { id: "GND", label: "GND", role: "gnd", aliases: ["CCW", "3", "LOW"] },
    ],
  },
  battery: {
    left: [{ id: "NEG", label: "-", role: "gnd", aliases: ["GND", "-"] }],
    right: [{ id: "POS", label: "+", role: "power_vin", aliases: ["VCC", "+"] }],
  },
  psu: {
    right: [
      { id: "V5", label: "+5V", role: "power_5v", aliases: ["VOUT", "5V", "VCC", "+"] },
      { id: "GND", label: "GND", role: "gnd", aliases: ["-", "NEG"] },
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
    templateId: "usb-5v-power",
    category: "power",
    label: "USB 5V Power",
    shortDesc: "1-cord USB cable supply (5V 500mA)",
    defaultValue: "5V 0.5A",
    spec: {
      name: "USB 5V Power",
      subtitle: "USB Cable · 5V 500mA",
      kind: "psu",
      voltage: "5V",
      value: "5V 0.5A",
      props: {
        outputVoltageV: 5,
        maxCurrentA: 0.5,
      },
      pins: {
        right: [
          {
            id: "USB",
            label: "USB 5V",
            role: "usb_power",
            voltage: "5V",
            aliases: ["USB_PWR", "V5", "VOUT", "5V"],
          },
        ],
      },
    },
  },
  {
    templateId: "dc-barrel-9v",
    category: "power",
    label: "DC Barrel Adapter (9V)",
    shortDesc: "1-cord DC barrel plug (7–12V 1A)",
    defaultValue: "9V 1A",
    spec: {
      name: "9V DC Barrel Adapter",
      subtitle: "Wall Adapter · 9V 1A",
      kind: "psu",
      voltage: "9V",
      value: "9V 1A",
      props: {
        outputVoltageV: 9,
        maxCurrentA: 1,
      },
      pins: {
        right: [
          {
            id: "DC_OUT",
            label: "DC 9V",
            role: "barrel_power",
            voltage: "9V",
            aliases: ["BARREL", "DC_IN", "VOUT"],
          },
        ],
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
    category: "active",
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
    category: "active",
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

  // Active semiconductors & electromechanical parts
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
    category: "passive",
    label: "Potentiometer",
    shortDesc: "10kΩ rotary analog dial",
    defaultValue: "10kΩ",
    spec: {
      name: "Potentiometer",
      kind: "potentiometer",
      value: "10kΩ",
      pins: {
        left: [
          { id: "VCC", label: "VCC", role: "power_vcc", aliases: ["CW", "1", "HIGH"] },
          { id: "OUT", label: "WIPER", role: "analog", aliases: ["WIPER", "W", "2", "MID"] },
          { id: "GND", label: "GND", role: "gnd", aliases: ["CCW", "3", "LOW"] },
        ],
      },
    },
  },
  {
    templateId: "buzzer",
    category: "actuator",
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
    category: "actuator",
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

  // MCUs, Sensors, Displays & Actuators (powered by manufacturer-keyed revision database)
  {
    templateId: "mcu-esp32-s3",
    category: "mcu",
    label: "ESP32-S3-DevKitC-1 (N16R8)",
    shortDesc: "Espressif · 44-pin, 16MB/8MB PSRAM, Dual USB-C",
    spec: {
      template: "espressif/esp32-s3-devkitc-1-n16r8",
      kind: "mcu",
    },
  },
  {
    templateId: "mcu-seeed-xiao-c3",
    category: "mcu",
    label: "Seeed XIAO ESP32-C3",
    shortDesc: "Seeed Studio · 14-pad RISC-V (D0=GPIO2)",
    spec: {
      template: "seeed/xiao-esp32c3",
      kind: "mcu",
    },
  },
  {
    templateId: "mcu-seeed-xiao",
    category: "mcu",
    label: "Seeed XIAO ESP32-S3",
    shortDesc: "Seeed Studio · 14-pad Dual-Core PSRAM (D0=GPIO1)",
    spec: {
      template: "seeed/xiao-esp32s3",
      kind: "mcu",
    },
  },
  {
    templateId: "mcu-esp32",
    category: "mcu",
    label: "ESP32 DevKit V1 (30-Pin)",
    shortDesc: "Espressif / DOIT · WROOM-32, 3.3V Wi-Fi/BT",
    spec: {
      template: "espressif/esp32-devkit-v1",
      kind: "mcu",
    },
  },
  {
    templateId: "mcu-uno",
    category: "mcu",
    label: "Arduino Uno R3",
    shortDesc: "Arduino · ATmega328P, 5V, A000066",
    spec: {
      template: "arduino/uno-r3",
      kind: "mcu",
    },
  },
  {
    templateId: "mcu-nano",
    category: "mcu",
    label: "Arduino Nano V3",
    shortDesc: "Arduino · ATmega328P, 30-pin DIP, A000005",
    spec: {
      template: "arduino/nano-v3",
      kind: "mcu",
    },
  },
  {
    templateId: "mcu-pico",
    category: "mcu",
    label: "Raspberry Pi Pico",
    shortDesc: "Raspberry Pi · RP2040, 40+3 pads, 3.3V",
    spec: {
      template: "raspberrypi/pico",
      kind: "mcu",
    },
  },
  {
    templateId: "mcu-esp32-c3-supermini",
    category: "mcu",
    label: "ESP32-C3 SuperMini",
    shortDesc: "Espressif · 16-pin compact USB-C RISC-V",
    spec: {
      template: "espressif/esp32-c3-supermini",
      kind: "mcu",
    },
  },
  {
    templateId: "sensor-gy521",
    category: "sensor",
    label: "GY-521 (MPU-6050 IMU)",
    shortDesc: "InvenSense · 6-axis Accel + Gyro, I2C",
    spec: {
      template: "invensense/mpu6050-gy521",
      kind: "sensor",
    },
  },
  {
    templateId: "display-ssd1306",
    category: "display",
    label: '0.96" OLED (SSD1306)',
    shortDesc: "Solomon · 128×64 I2C OLED display",
    spec: {
      template: "solomon/ssd1306-oled-096",
      kind: "display",
    },
  },
  {
    templateId: "display-st7789",
    category: "display",
    label: '1.3" IPS TFT (ST7789)',
    shortDesc: "Sitronix · 240×240 SPI TFT (3.3V only)",
    spec: {
      template: "sitronix/st7789-tft-13",
      kind: "display",
    },
  },
  {
    templateId: "sensor-bme280",
    category: "sensor",
    label: "BME280 Sensor",
    shortDesc: "Bosch · Temp, Humidity & Pressure (3.3V)",
    spec: {
      template: "bosch/bme280-breakout",
      kind: "sensor",
    },
  },
  {
    templateId: "sensor-hcsr04",
    category: "sensor",
    label: "HC-SR04 Ultrasonic",
    shortDesc: "5V sonar distance sensor (2–400 cm)",
    spec: {
      template: "hc/hc-sr04",
      kind: "sensor",
    },
  },
  {
    templateId: "driver-l298n",
    category: "actuator",
    label: "L298N Motor Driver",
    shortDesc: "ST · Dual H-Bridge DC/Stepper driver (2A)",
    spec: {
      template: "st/l298n-motor-driver",
      kind: "actuator",
    },
  },
  {
    templateId: "actuator-relay-1ch",
    category: "actuator",
    label: "1-Ch 5V Relay Module",
    shortDesc: "Songle · SRD-05VDC 10A isolated switch",
    spec: {
      template: "songle/relay-1ch-5v",
      kind: "actuator",
    },
  },
  {
    templateId: "sensor-i2c",
    category: "sensor",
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
