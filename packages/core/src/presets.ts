export type ThemeMode = "light" | "dark";

export interface WirePaletteSwatch {
  /** Primary inner wire color */
  stroke: string;
  /** Subtle outer casing border for high contrast on light/dark backgrounds */
  casing: string;
  /** Readable badge text color when rendered on top of the wire color */
  onColor: string;
}

export interface ColorPreset {
  id: string;
  label: string;
  shortLabel: string;
  category: "semantic" | "dupont";
  description: string;
  light: WirePaletteSwatch;
  dark: WirePaletteSwatch;
}

/**
 * Standard semantic electronics color presets.
 * Deliberately separates 5V (Red) from 3.3V (Orange) as a visual safety guardrail,
 * and uses Qwiic/STEMMA QT conventions for I2C (Blue SDA, Yellow/Amber SCL).
 */
export const SEMANTIC_PRESETS: readonly ColorPreset[] = [
  {
    id: "usb",
    label: "USB Cable (5V)",
    shortLabel: "USB",
    category: "semantic",
    description: "1-cord USB power cable (carries 5V + GND inside jacket)",
    light: { stroke: "#334155", casing: "#0F172A", onColor: "#FFFFFF" },
    dark: { stroke: "#64748B", casing: "#CBD5E1", onColor: "#FFFFFF" },
  },
  {
    id: "barrel",
    label: "DC Barrel Cable",
    shortLabel: "DC",
    category: "semantic",
    description: "1-cord coaxial DC barrel power cable (7–12V + GND inside jacket)",
    light: { stroke: "#27272A", casing: "#B45309", onColor: "#FFFFFF" },
    dark: { stroke: "#3F3F46", casing: "#F59E0B", onColor: "#FFFFFF" },
  },
  {
    id: "5v",
    label: "5V / VIN (Red)",
    shortLabel: "5V",
    category: "semantic",
    description: "5V power supply, VBUS, or VIN rail",
    light: { stroke: "#DC2626", casing: "#991B1B", onColor: "#FFFFFF" },
    dark: { stroke: "#EF4444", casing: "#FCA5A5", onColor: "#FFFFFF" },
  },
  {
    id: "3v3",
    label: "3.3V (Orange)",
    shortLabel: "3.3V",
    category: "semantic",
    description: "3.3V power rail (visually distinct from 5V)",
    light: { stroke: "#EA580C", casing: "#9A3412", onColor: "#FFFFFF" },
    dark: { stroke: "#FB923C", casing: "#FED7AA", onColor: "#111827" },
  },
  {
    id: "gnd",
    label: "GND (Black)",
    shortLabel: "GND",
    category: "semantic",
    description: "Common ground / 0V reference",
    light: { stroke: "#18181B", casing: "#09090B", onColor: "#FFFFFF" },
    dark: { stroke: "#18181B", casing: "#94A3B8", onColor: "#FFFFFF" },
  },
  {
    id: "sda",
    label: "I2C SDA (Blue)",
    shortLabel: "SDA",
    category: "semantic",
    description: "I2C serial data (Qwiic / STEMMA QT Blue)",
    light: { stroke: "#2563EB", casing: "#1E40AF", onColor: "#FFFFFF" },
    dark: { stroke: "#60A5FA", casing: "#BFDBFE", onColor: "#0F172A" },
  },
  {
    id: "scl",
    label: "I2C SCL (Yellow)",
    shortLabel: "SCL",
    category: "semantic",
    description: "I2C serial clock (Qwiic / STEMMA QT Yellow)",
    light: { stroke: "#CA8A04", casing: "#854D0E", onColor: "#FFFFFF" },
    dark: { stroke: "#FACC15", casing: "#FEF08A", onColor: "#111827" },
  },
  {
    id: "mosi",
    label: "SPI MOSI (Green)",
    shortLabel: "MOSI",
    category: "semantic",
    description: "SPI Controller-Out Peripheral-In",
    light: { stroke: "#16A34A", casing: "#166534", onColor: "#FFFFFF" },
    dark: { stroke: "#4ADE80", casing: "#BBF7D0", onColor: "#052E16" },
  },
  {
    id: "miso",
    label: "SPI MISO (Purple)",
    shortLabel: "MISO",
    category: "semantic",
    description: "SPI Controller-In Peripheral-Out",
    light: { stroke: "#9333EA", casing: "#6B21A8", onColor: "#FFFFFF" },
    dark: { stroke: "#C084FC", casing: "#E9D5FF", onColor: "#1E1B4B" },
  },
  {
    id: "sck",
    label: "SPI SCK (Cyan)",
    shortLabel: "SCK",
    category: "semantic",
    description: "SPI serial clock",
    light: { stroke: "#0891B2", casing: "#155E75", onColor: "#FFFFFF" },
    dark: { stroke: "#22D3EE", casing: "#A5F3FC", onColor: "#083344" },
  },
  {
    id: "cs",
    label: "SPI CS (Brown)",
    shortLabel: "CS",
    category: "semantic",
    description: "SPI chip select / slave select",
    light: { stroke: "#92400E", casing: "#78350F", onColor: "#FFFFFF" },
    dark: { stroke: "#9A5B2F", casing: "#D6A57E", onColor: "#FFFFFF" },
  },
  {
    id: "tx",
    label: "UART TX (Teal)",
    shortLabel: "TX",
    category: "semantic",
    description: "UART transmit line",
    light: { stroke: "#0D9488", casing: "#115E59", onColor: "#FFFFFF" },
    dark: { stroke: "#2DD4BF", casing: "#99F6E4", onColor: "#042F2E" },
  },
  {
    id: "rx",
    label: "UART RX (Magenta)",
    shortLabel: "RX",
    category: "semantic",
    description: "UART receive line",
    light: { stroke: "#DB2777", casing: "#9D174D", onColor: "#FFFFFF" },
    dark: { stroke: "#F472B6", casing: "#FBCFE8", onColor: "#500724" },
  },
  {
    id: "analog",
    label: "Analog / ADC (Rose)",
    shortLabel: "ADC",
    category: "semantic",
    description: "Analog input or PWM signal",
    light: { stroke: "#E11D48", casing: "#9F1239", onColor: "#FFFFFF" },
    dark: { stroke: "#FB7185", casing: "#FECDD3", onColor: "#4C0519" },
  },
  {
    id: "gpio",
    label: "GPIO / Digital (Indigo)",
    shortLabel: "GPIO",
    category: "semantic",
    description: "General purpose digital signal",
    light: { stroke: "#4F46E5", casing: "#3730A3", onColor: "#FFFFFF" },
    dark: { stroke: "#818CF8", casing: "#C7D2FE", onColor: "#1E1B4B" },
  },
] as const;

/**
 * Standard 10-color Dupont jumper ribbon palette in exact resistor-code order:
 * Black, Brown, Red, Orange, Yellow, Green, Blue, Purple, Grey, White.
 */
export const DUPONT_PRESETS: readonly ColorPreset[] = [
  {
    id: "black",
    label: "Black",
    shortLabel: "BLK",
    category: "dupont",
    description: "Dupont ribbon: Black",
    light: { stroke: "#18181B", casing: "#09090B", onColor: "#FFFFFF" },
    dark: { stroke: "#18181B", casing: "#94A3B8", onColor: "#FFFFFF" },
  },
  {
    id: "brown",
    label: "Brown",
    shortLabel: "BRN",
    category: "dupont",
    description: "Dupont ribbon: Brown",
    light: { stroke: "#854D0E", casing: "#5C3409", onColor: "#FFFFFF" },
    dark: { stroke: "#9A5B2F", casing: "#D6A57E", onColor: "#FFFFFF" },
  },
  {
    id: "red",
    label: "Red",
    shortLabel: "RED",
    category: "dupont",
    description: "Dupont ribbon: Red",
    light: { stroke: "#DC2626", casing: "#991B1B", onColor: "#FFFFFF" },
    dark: { stroke: "#EF4444", casing: "#FCA5A5", onColor: "#FFFFFF" },
  },
  {
    id: "orange",
    label: "Orange",
    shortLabel: "ORG",
    category: "dupont",
    description: "Dupont ribbon: Orange",
    light: { stroke: "#EA580C", casing: "#9A3412", onColor: "#FFFFFF" },
    dark: { stroke: "#FB923C", casing: "#FED7AA", onColor: "#111827" },
  },
  {
    id: "yellow",
    label: "Yellow",
    shortLabel: "YEL",
    category: "dupont",
    description: "Dupont ribbon: Yellow",
    light: { stroke: "#CA8A04", casing: "#854D0E", onColor: "#FFFFFF" },
    dark: { stroke: "#FACC15", casing: "#FEF08A", onColor: "#111827" },
  },
  {
    id: "green",
    label: "Green",
    shortLabel: "GRN",
    category: "dupont",
    description: "Dupont ribbon: Green",
    light: { stroke: "#16A34A", casing: "#166534", onColor: "#FFFFFF" },
    dark: { stroke: "#4ADE80", casing: "#BBF7D0", onColor: "#052E16" },
  },
  {
    id: "blue",
    label: "Blue",
    shortLabel: "BLU",
    category: "dupont",
    description: "Dupont ribbon: Blue",
    light: { stroke: "#2563EB", casing: "#1E40AF", onColor: "#FFFFFF" },
    dark: { stroke: "#60A5FA", casing: "#BFDBFE", onColor: "#0F172A" },
  },
  {
    id: "purple",
    label: "Purple",
    shortLabel: "PUR",
    category: "dupont",
    description: "Dupont ribbon: Purple / Violet",
    light: { stroke: "#9333EA", casing: "#6B21A8", onColor: "#FFFFFF" },
    dark: { stroke: "#C084FC", casing: "#E9D5FF", onColor: "#1E1B4B" },
  },
  {
    id: "grey",
    label: "Grey",
    shortLabel: "GRY",
    category: "dupont",
    description: "Dupont ribbon: Grey",
    light: { stroke: "#64748B", casing: "#334155", onColor: "#FFFFFF" },
    dark: { stroke: "#94A3B8", casing: "#E2E8F0", onColor: "#0F172A" },
  },
  {
    id: "white",
    label: "White",
    shortLabel: "WHT",
    category: "dupont",
    description: "Dupont ribbon: White (outlined for light-mode contrast)",
    light: { stroke: "#F8FAFC", casing: "#475569", onColor: "#0F172A" },
    dark: { stroke: "#F8FAFC", casing: "#94A3B8", onColor: "#0F172A" },
  },
] as const;

export const ALL_COLOR_PRESETS: readonly ColorPreset[] = [
  ...SEMANTIC_PRESETS,
  ...DUPONT_PRESETS,
];

const PRESET_MAP = new Map<string, ColorPreset>();
for (const preset of ALL_COLOR_PRESETS) {
  PRESET_MAP.set(preset.id.toLowerCase(), preset);
}

const COLOR_ALIASES: Record<string, string> = {
  "3.3v": "3v3",
  vcc: "5v",
  vin: "5v",
  vbus: "5v",
  ground: "gnd",
  vss: "gnd",
  clk: "sck",
  sclk: "sck",
  ss: "cs",
  ncs: "cs",
  txd: "tx",
  rxd: "rx",
  adc: "analog",
  pwm: "gpio",
  violet: "purple",
  gray: "grey",
  cyan: "sck",
  teal: "tx",
  magenta: "rx",
  pink: "rx",
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface ResolvedWireColor {
  presetId: string | null;
  label: string;
  stroke: string;
  casing: string;
  onColor: string;
  isCustom: boolean;
}

export function getPresetByKey(key: string): ColorPreset | undefined {
  const normalized = key.trim().toLowerCase();
  const mapped = COLOR_ALIASES[normalized] ?? normalized;
  return PRESET_MAP.get(mapped);
}

/**
 * Infers a semantic preset ID from pin roles or pin labels when the AI omits wire.color.
 */
export function inferSemanticPresetId(hints: string[]): string | null {
  const joined = hints
    .filter(Boolean)
    .map((h) => h.trim().toUpperCase())
    .join(" ");

  if (!joined) return null;

  if (/\b(GND|AGND|DGND|VSS|GROUND)\b/.test(joined)) return "gnd";
  if (/\b(3V3|3\.3V|VDD_3V3|VCC_3V3|3V3_OUT)\b/.test(joined)) return "3v3";
  if (/\b(5V|5\.0V|VBUS|VIN|VBAT|RAW|VCC_5V)\b/.test(joined)) return "5v";
  if (/\b(SDA|I2C_SDA)\b/.test(joined)) return "sda";
  if (/\b(SCL|I2C_SCL)\b/.test(joined)) return "scl";
  if (/\b(MOSI|SDI|DIN|COPI)\b/.test(joined)) return "mosi";
  if (/\b(MISO|SDO|DOUT|CIPO)\b/.test(joined)) return "miso";
  if (/\b(SCK|SCLK|SPI_CLK|CLK)\b/.test(joined)) return "sck";
  if (/\b(CS|SS|NCS|NSS|CE0|CE1|TFT_CS|SD_CS)\b/.test(joined)) return "cs";
  if (/\b(TX|TXD|UART_TX|TX0|TX1|TX2)\b/.test(joined)) return "tx";
  if (/\b(RX|RXD|UART_RX|RX0|RX1|RX2)\b/.test(joined)) return "rx";
  if (/\b(ADC|AIN|A[0-9]|A1[0-5]|ANALOG)\b/.test(joined)) return "analog";
  if (/\b(VCC|VDD|PWR|POWER)\b/.test(joined)) return "5v";

  return null;
}

const FALLBACK_DUPONT_CYCLE = [
  "blue",
  "green",
  "purple",
  "yellow",
  "orange",
  "brown",
  "grey",
  "white",
] as const;

export function resolveWireColor(
  colorInput: string | undefined,
  signalHints: string[],
  theme: ThemeMode,
  fallbackIndex = 0,
): ResolvedWireColor {
  if (colorInput && colorInput.trim().length > 0) {
    const trimmed = colorInput.trim();
    const preset = getPresetByKey(trimmed);
    if (preset) {
      const swatch = preset[theme];
      return {
        presetId: preset.id,
        label: preset.label,
        stroke: swatch.stroke,
        casing: swatch.casing,
        onColor: swatch.onColor,
        isCustom: false,
      };
    }

    if (HEX_COLOR_RE.test(trimmed)) {
      return {
        presetId: null,
        label: trimmed.toUpperCase(),
        stroke: trimmed,
        casing: theme === "light" ? "#1E293B" : "#E2E8F0",
        onColor: "#FFFFFF",
        isCustom: true,
      };
    }
  }

  const inferredId = inferSemanticPresetId(signalHints);
  if (inferredId) {
    const preset = PRESET_MAP.get(inferredId)!;
    const swatch = preset[theme];
    return {
      presetId: preset.id,
      label: preset.label,
      stroke: swatch.stroke,
      casing: swatch.casing,
      onColor: swatch.onColor,
      isCustom: false,
    };
  }

  const cycleKey =
    FALLBACK_DUPONT_CYCLE[Math.abs(fallbackIndex) % FALLBACK_DUPONT_CYCLE.length] ??
    "blue";
  const fallbackPreset = PRESET_MAP.get(cycleKey)!;
  const swatch = fallbackPreset[theme];
  return {
    presetId: fallbackPreset.id,
    label: fallbackPreset.label,
    stroke: swatch.stroke,
    casing: swatch.casing,
    onColor: swatch.onColor,
    isCustom: false,
  };
}

export interface BoardAccentColors {
  headerBg: string;
  headerText: string;
  border: string;
  bodyBg: string;
  badgeBg: string;
  badgeText: string;
}

const BOARD_ACCENTS: Record<
  string,
  { light: BoardAccentColors; dark: BoardAccentColors }
> = {
  mcu: {
    light: {
      headerBg: "#1E3A8A",
      headerText: "#FFFFFF",
      border: "#3B82F6",
      bodyBg: "#FFFFFF",
      badgeBg: "#DBEAFE",
      badgeText: "#1E40AF",
    },
    dark: {
      headerBg: "#1D4ED8",
      headerText: "#F8FAFC",
      border: "#60A5FA",
      bodyBg: "#111827",
      badgeBg: "#1E3A8A",
      badgeText: "#BFDBFE",
    },
  },
  sensor: {
    light: {
      headerBg: "#065F46",
      headerText: "#FFFFFF",
      border: "#10B981",
      bodyBg: "#FFFFFF",
      badgeBg: "#D1FAE5",
      badgeText: "#065F46",
    },
    dark: {
      headerBg: "#047857",
      headerText: "#F8FAFC",
      border: "#34D399",
      bodyBg: "#111827",
      badgeBg: "#064E3B",
      badgeText: "#A7F3D0",
    },
  },
  display: {
    light: {
      headerBg: "#5B21B6",
      headerText: "#FFFFFF",
      border: "#8B5CF6",
      bodyBg: "#FFFFFF",
      badgeBg: "#EDE9FE",
      badgeText: "#5B21B6",
    },
    dark: {
      headerBg: "#6D28D9",
      headerText: "#F8FAFC",
      border: "#A78BFA",
      bodyBg: "#111827",
      badgeBg: "#4C1D95",
      badgeText: "#DDD6FE",
    },
  },
  power: {
    light: {
      headerBg: "#991B1B",
      headerText: "#FFFFFF",
      border: "#EF4444",
      bodyBg: "#FFFFFF",
      badgeBg: "#FEE2E2",
      badgeText: "#991B1B",
    },
    dark: {
      headerBg: "#B91C1C",
      headerText: "#F8FAFC",
      border: "#F87171",
      bodyBg: "#111827",
      badgeBg: "#7F1D1D",
      badgeText: "#FECACA",
    },
  },
  actuator: {
    light: {
      headerBg: "#9D174D",
      headerText: "#FFFFFF",
      border: "#EC4899",
      bodyBg: "#FFFFFF",
      badgeBg: "#FCE7F3",
      badgeText: "#9D174D",
    },
    dark: {
      headerBg: "#BE185D",
      headerText: "#F8FAFC",
      border: "#F472B6",
      bodyBg: "#111827",
      badgeBg: "#831843",
      badgeText: "#FBCFE8",
    },
  },
  rail: {
    light: {
      headerBg: "#334155",
      headerText: "#FFFFFF",
      border: "#64748B",
      bodyBg: "#F8FAFC",
      badgeBg: "#E2E8F0",
      badgeText: "#334155",
    },
    dark: {
      headerBg: "#334155",
      headerText: "#F8FAFC",
      border: "#94A3B8",
      bodyBg: "#1E293B",
      badgeBg: "#0F172A",
      badgeText: "#CBD5E1",
    },
  },
  module: {
    light: {
      headerBg: "#1E293B",
      headerText: "#FFFFFF",
      border: "#64748B",
      bodyBg: "#FFFFFF",
      badgeBg: "#F1F5F9",
      badgeText: "#334155",
    },
    dark: {
      headerBg: "#334155",
      headerText: "#F8FAFC",
      border: "#64748B",
      bodyBg: "#111827",
      badgeBg: "#1E293B",
      badgeText: "#CBD5E1",
    },
  },
  battery: {
    light: {
      headerBg: "#B91C1C",
      headerText: "#FFFFFF",
      border: "#EF4444",
      bodyBg: "#FFFBFB",
      badgeBg: "#FEE2E2",
      badgeText: "#991B1B",
    },
    dark: {
      headerBg: "#991B1B",
      headerText: "#F8FAFC",
      border: "#F87171",
      bodyBg: "#111827",
      badgeBg: "#7F1D1D",
      badgeText: "#FECACA",
    },
  },
  psu: {
    light: {
      headerBg: "#B45309",
      headerText: "#FFFFFF",
      border: "#F59E0B",
      bodyBg: "#FFFDF7",
      badgeBg: "#FEF3C7",
      badgeText: "#92400E",
    },
    dark: {
      headerBg: "#92400E",
      headerText: "#F8FAFC",
      border: "#FBBF24",
      bodyBg: "#111827",
      badgeBg: "#78350F",
      badgeText: "#FDE68A",
    },
  },
  regulator: {
    light: {
      headerBg: "#9A3412",
      headerText: "#FFFFFF",
      border: "#EA580C",
      bodyBg: "#FFFFFF",
      badgeBg: "#FFEDD5",
      badgeText: "#9A3412",
    },
    dark: {
      headerBg: "#9A3412",
      headerText: "#F8FAFC",
      border: "#FB923C",
      bodyBg: "#111827",
      badgeBg: "#7C2D12",
      badgeText: "#FED7AA",
    },
  },
  resistor: {
    light: {
      headerBg: "#854D0E",
      headerText: "#FFFFFF",
      border: "#CA8A04",
      bodyBg: "#FFFDF5",
      badgeBg: "#FEF9C3",
      badgeText: "#854D0E",
    },
    dark: {
      headerBg: "#713F12",
      headerText: "#FEFCE8",
      border: "#EAB308",
      bodyBg: "#111827",
      badgeBg: "#422006",
      badgeText: "#FEF08A",
    },
  },
  led: {
    light: {
      headerBg: "#BE123C",
      headerText: "#FFFFFF",
      border: "#F43F5E",
      bodyBg: "#FFFFFF",
      badgeBg: "#FFE4E6",
      badgeText: "#9F1239",
    },
    dark: {
      headerBg: "#9F1239",
      headerText: "#F8FAFC",
      border: "#FB7185",
      bodyBg: "#111827",
      badgeBg: "#881337",
      badgeText: "#FECDD3",
    },
  },
  capacitor: {
    light: {
      headerBg: "#0F766E",
      headerText: "#FFFFFF",
      border: "#14B8A6",
      bodyBg: "#FFFFFF",
      badgeBg: "#CCFBF1",
      badgeText: "#115E59",
    },
    dark: {
      headerBg: "#115E59",
      headerText: "#F8FAFC",
      border: "#2DD4BF",
      bodyBg: "#111827",
      badgeBg: "#134E4A",
      badgeText: "#99F6E4",
    },
  },
  diode: {
    light: {
      headerBg: "#334155",
      headerText: "#FFFFFF",
      border: "#64748B",
      bodyBg: "#FFFFFF",
      badgeBg: "#E2E8F0",
      badgeText: "#1E293B",
    },
    dark: {
      headerBg: "#334155",
      headerText: "#F8FAFC",
      border: "#94A3B8",
      bodyBg: "#111827",
      badgeBg: "#1E293B",
      badgeText: "#E2E8F0",
    },
  },
  transistor: {
    light: {
      headerBg: "#4338CA",
      headerText: "#FFFFFF",
      border: "#6366F1",
      bodyBg: "#FFFFFF",
      badgeBg: "#E0E7FF",
      badgeText: "#3730A3",
    },
    dark: {
      headerBg: "#3730A3",
      headerText: "#F8FAFC",
      border: "#818CF8",
      bodyBg: "#111827",
      badgeBg: "#312E81",
      badgeText: "#C7D2FE",
    },
  },
  mosfet: {
    light: {
      headerBg: "#4338CA",
      headerText: "#FFFFFF",
      border: "#6366F1",
      bodyBg: "#FFFFFF",
      badgeBg: "#E0E7FF",
      badgeText: "#3730A3",
    },
    dark: {
      headerBg: "#3730A3",
      headerText: "#F8FAFC",
      border: "#818CF8",
      bodyBg: "#111827",
      badgeBg: "#312E81",
      badgeText: "#C7D2FE",
    },
  },
  button: {
    light: {
      headerBg: "#0369A1",
      headerText: "#FFFFFF",
      border: "#0EA5E9",
      bodyBg: "#FFFFFF",
      badgeBg: "#E0F2FE",
      badgeText: "#075985",
    },
    dark: {
      headerBg: "#075985",
      headerText: "#F8FAFC",
      border: "#38BDF8",
      bodyBg: "#111827",
      badgeBg: "#0C4A6E",
      badgeText: "#BAE6FD",
    },
  },
  buzzer: {
    light: {
      headerBg: "#A16207",
      headerText: "#FFFFFF",
      border: "#EAB308",
      bodyBg: "#FFFFFF",
      badgeBg: "#FEF9C3",
      badgeText: "#854D0E",
    },
    dark: {
      headerBg: "#854D0E",
      headerText: "#F8FAFC",
      border: "#FACC15",
      bodyBg: "#111827",
      badgeBg: "#713F12",
      badgeText: "#FEF08A",
    },
  },
  potentiometer: {
    light: {
      headerBg: "#0369A1",
      headerText: "#FFFFFF",
      border: "#0EA5E9",
      bodyBg: "#FFFFFF",
      badgeBg: "#E0F2FE",
      badgeText: "#075985",
    },
    dark: {
      headerBg: "#075985",
      headerText: "#F8FAFC",
      border: "#38BDF8",
      bodyBg: "#111827",
      badgeBg: "#0C4A6E",
      badgeText: "#BAE6FD",
    },
  },
  servo: {
    light: {
      headerBg: "#9D174D",
      headerText: "#FFFFFF",
      border: "#EC4899",
      bodyBg: "#FFFFFF",
      badgeBg: "#FCE7F3",
      badgeText: "#9D174D",
    },
    dark: {
      headerBg: "#BE185D",
      headerText: "#F8FAFC",
      border: "#F472B6",
      bodyBg: "#111827",
      badgeBg: "#831843",
      badgeText: "#FBCFE8",
    },
  },
};

export function resolveBoardAccent(
  boardKind: string,
  customColor: string | undefined,
  theme: ThemeMode,
): BoardAccentColors {
  const base = (BOARD_ACCENTS[boardKind] ?? BOARD_ACCENTS.module)![theme];
  if (!customColor) return base;

  const trimmed = customColor.trim();
  if (HEX_COLOR_RE.test(trimmed)) {
    return {
      ...base,
      headerBg: trimmed,
      border: trimmed,
    };
  }
  const preset = getPresetByKey(trimmed);
  if (preset) {
    return {
      ...base,
      headerBg: preset[theme].stroke,
      border: preset[theme].stroke,
    };
  }
  return base;
}
