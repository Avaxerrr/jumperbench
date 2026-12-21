import { getPsuChannel } from "./powerSupply.js";
import { z } from "zod";
import { inferSemanticPresetId } from "./presets.js";
import { getAllComponentTemplates, getPartDefinition, getPartPowerSources, getPartSimulation, isPartController } from "./parts/registry.js";
import { PowerProfileSchema, validatePowerProfileForPins, type PowerProfile } from "./powerProfiles.js";
import { WireElectricalSchema, type WireElectrical } from "./powerPhysics.js";
import {BehaviorProgramSchema,type BehaviorProgram} from './behaviorProgramSchema.js';
import {validateBehaviorProgram} from './behaviorPrograms.js';
import { getDefaultPinsForKind } from "./components.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";

export const PinSideSchema = z.enum(["left", "right", "top", "bottom"]);
export type PinSide = z.infer<typeof PinSideSchema>;

export type KnownBoardKind =
  | "mcu"
  | "sensor"
  | "display"
  | "power"
  | "actuator"
  | "rail"
  | "module"
  | "battery"
  | "psu"
  | "regulator"
  | "resistor"
  | "led"
  | "capacitor"
  | "diode"
  | "transistor"
  | "mosfet"
  | "button"
  | "buzzer"
  | "potentiometer"
  | "servo";

/** Open string schema so plugins can register custom component kinds without editing core */
export const BoardKindSchema = z.string().min(1);
export type BoardKind = KnownBoardKind | (string & {});

export type KnownBoardVisual =
  | "auto"
  | "esp32-s3"
  | "esp32-devkit"
  | "seeed-xiao"
  | "arduino-uno"
  | "arduino-nano"
  | "rpi-pico"
  | "display"
  | "breakout"
  | "breadboard-rail"
  | "generic";

/** Open string schema so plugins can register custom board silhouettes */
export const BoardVisualSchema = z.string().min(1);
export type BoardVisual = KnownBoardVisual | (string & {});

export const BoardPositionHintSchema = z.enum([
  "auto",
  "left",
  "center",
  "right",
  "top",
  "bottom",
]);
export type BoardPositionHint = z.infer<typeof BoardPositionHintSchema>;

export const PinRoleSchema = z.enum([
  "power_5v",
  "power_3v3",
  "power_vin",
  "power_vcc",
  "usb_power",
  "barrel_power",
  "gnd",
  "i2c_sda",
  "i2c_scl",
  "spi_mosi",
  "spi_miso",
  "spi_sck",
  "spi_cs",
  "uart_tx",
  "uart_rx",
  "analog",
  "pwm",
  "gpio",
  "other",
]);
export type PinRole = z.infer<typeof PinRoleSchema>;

export function isUartRole(role: PinRole): role is "uart_tx" | "uart_rx" {
  return role === "uart_tx" || role === "uart_rx";
}

export const PinObjectSchema = z.object({
  id: z.string().min(1, "Pin id is required"),
  label: z.string().min(1).optional(),
  role: PinRoleSchema.optional(),
  /** Optional voltage rating or range, e.g. "3.3V", "5V", "3.3V-5V" */
  voltage: z.string().optional(),
  /** Optional breadboard coordinate tag, e.g. "J12" or "Row 14" */
  row: z.string().optional(),
  /** Marks pin as intentionally unused / dimmed */
  unused: z.boolean().optional(),
  /** Short maker note (shown on hover/inspector) */
  note: z.string().optional(),
  /** Alternative function names, e.g. ["SDA", "D21"] */
  aliases: z.array(z.string()).optional(),
});

export const PinInputSchema = z.union([z.string().min(1), PinObjectSchema]);
export type PinInput = z.infer<typeof PinInputSchema>;

export const BoardPinsSchema = z.object({
  left: z.array(PinInputSchema).optional(),
  right: z.array(PinInputSchema).optional(),
  top: z.array(PinInputSchema).optional(),
  bottom: z.array(PinInputSchema).optional(),
});

export const BoardSizeModeSchema = z.enum(["silhouette", "auto", "custom"]);
export type BoardSizeMode = z.infer<typeof BoardSizeModeSchema>;

export const BoardSpecSchema = z.object({
  id: z.string().min(1, "Board id is required"),
  /** Selects the same preset as Add Part; explicit instance fields still override defaults. */
  catalogId: z.string().describe("Palette preset ID returned as templateId by component discovery. Inherits its pins and defaults; explicit manufacturer template takes precedence.").optional(),
  /** Optional presentation override. Unknown future icon IDs retain the type's fallback icon. */
  iconId: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/, "Invalid component icon ID").optional(),
  /** Optional manufacturer-keyed revision template (e.g. "espressif/esp32-s3-devkitc-1-n16r8", "seeed/xiao-esp32c3") */
  template: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  subtitle: z.string().optional(),
  kind: BoardKindSchema.optional().default("module"),
  /** Optional physical board silhouette skin (auto-detected from name if omitted) */
  visual: BoardVisualSchema.optional().default("auto"),
  /** Sizing strategy: official physical silhouette proportions, auto-fit to pin count, or custom WxH */
  sizeMode: BoardSizeModeSchema.optional(),
  /** Clockwise drawing angle. Pin identity and electrical properties are unchanged. */
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
  /** Optional custom width in SVG px (used when sizeMode === "custom") */
  width: z.number().min(100).max(800).optional(),
  /** Optional custom height in SVG px (used when sizeMode === "custom") */
  height: z.number().min(80).max(1000).optional(),
  /** Logic or operating voltage, e.g. "3.3V", "5V", "3.3V-5V" */
  voltage: z.string().optional(),
  /** Component value / spec, e.g. "220Ω", "100µF", "Red", "2N2222", "9V" */
  value: z.string().optional(),
  /** Typed electrical properties per component kind (e.g. resistanceOhms, forwardVoltageV, vgsThresholdV) */
  props: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  /** Declarative electrical model. null explicitly suppresses an inherited stock profile. */
  powerProfile: PowerProfileSchema.nullable().optional(),
  behaviorProgram:BehaviorProgramSchema.optional(),
  /** Marks polarized 2-pin parts (electrolytic capacitor, diode, LED) */
  polarized: z.boolean().optional(),
  /** Optional accent color preset or hex */
  color: z.string().optional(),
  /** Optional placement hint for the auto-layout engine */
  position: BoardPositionHintSchema.optional().default("auto"),
  /** Optional for standard discrete parts (resistor, led, capacitor, diode, battery, etc.) */
  pins: BoardPinsSchema.optional(),
  uartRoles: z.record(z.string().min(1), z.enum(["uart_rx", "uart_tx"])).optional()
    .describe("Firmware UART directions by canonical GPIO pin ID on this board. Replaces the map, {} clears it."),
});
export type BoardSpec = z.input<typeof BoardSpecSchema>;

export const WireSpecSchema = z.object({
  electrical: WireElectricalSchema.optional(),
  id: z.string().min(1).optional(),
  /** Pin reference formatted as "boardId.pinId" (or "boardId:pinId") */
  from: z.string().min(3, 'Wire "from" must be "boardId.pinId"'),
  /** Pin reference formatted as "boardId.pinId" (or "boardId:pinId") */
  to: z.string().min(3, 'Wire "to" must be "boardId.pinId"'),
  /** Semantic preset ("3v3", "gnd", "sda"...), Dupont color ("blue", "white"...), or hex */
  color: z.string().optional(),
  /** Filter groups such as ["Power", "GY-521"] */
  groups: z.array(z.string().min(1)).optional(),
  /** Optional short label for checklist or wire tooltip */
  label: z.string().optional(),
  /** Helpful wiring note or warning context */
  note: z.string().optional(),
});
export type WireSpec = z.input<typeof WireSpecSchema>;

/** Flat visual frames. Membership never changes electrical connectivity or Build order. */
export const CanvasGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  boardIds: z.array(z.string().min(1)).min(1),
});
export type CanvasGroup = z.infer<typeof CanvasGroupSchema>;

export const WiringSpecSchema = z.object({
  version: z.string().optional().default("1.0"),
  id: z.string().min(1).optional(),
  title: z.string().min(1, "Diagram title is required"),
  description: z.string().optional(),
  boards: z.array(BoardSpecSchema),
  wires: z.array(WireSpecSchema).default([]),
  canvasGroups: z.array(CanvasGroupSchema).optional(),
});
export type WiringSpecInput = z.input<typeof WiringSpecSchema>;
export type WiringSpec = z.output<typeof WiringSpecSchema>;

/**
 * Single source of truth for persisted user desk state shared across UI, Live Server,
 * standalone HTML artifacts, and MCP App `save_diagram_state`.
 */
export const PersistedDiagramStateSchema = z.object({
  /** Request-only: record a changed layout as an undoable revision. Ordinary checklist saves omit this. */
  recordLayoutHistory: z.boolean().optional(),
  wiredKeys: z.array(z.string()),
  colorOverrides: z.record(z.string(), z.string()),
  boardPositions: z
    .record(z.string(), z.object({ x: z.number(), y: z.number() }))
    .optional(),
  specOverride: WiringSpecSchema.optional(),
});
export type PersistedDiagramState = z.input<typeof PersistedDiagramStateSchema>;

/**
 * Reusable custom board or electronic part saved to the user's personal "My Library".
 * Shared across UI localStorage, Live Server `/api/library`, and MCP App persistence.
 */
export const SavedLibraryItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
  savedAt: z.string(),
  spec: BoardSpecSchema.omit({ id: true }),
});
export type SavedLibraryItem = z.input<typeof SavedLibraryItemSchema>;

/** Converts a live NormalizedBoard on the bench into a clean reusable BoardSpec (without id). */
export function boardToLibrarySpec(board: NormalizedBoard): Omit<BoardSpec, "id"> {
  const serializeSide = (pins: NormalizedPin[]) =>
    pins.length > 0
      ? pins.map((p) => ({
          id: p.id,
          label: p.label,
          role: board.uartRoles && Object.hasOwn(board.uartRoles, p.id) ? "gpio" as const : p.role,
          voltage: p.voltage?.raw,
          row: p.row,
          unused: p.unused || undefined,
          note: p.note,
          aliases: p.aliases.length > 0 ? p.aliases : undefined,
        }))
      : undefined;

  return {
    template: board.template,
    catalogId: board.catalogId,
    uartRoles: board.uartRoles && { ...board.uartRoles },
    iconId: board.iconId,
    name: board.name,
    subtitle: board.subtitle,
    kind: board.kind,
    visual: board.visual,
    sizeMode: board.sizeMode,
    rotation: board.rotation,
    width: board.customWidth,
    height: board.customHeight,
    voltage: board.voltage?.raw,
    value: board.value,
    props: board.props && Object.keys(board.props).length > 0 ? { ...board.props } : undefined,
    powerProfile: board.powerProfile === undefined ? undefined : structuredClone(board.powerProfile),
    behaviorProgram:board.behaviorProgram===undefined?undefined:structuredClone(board.behaviorProgram),
    polarized: board.polarized || undefined,
    color: board.color,
    pins: {
      left: serializeSide(board.pinsBySide.left),
      right: serializeSide(board.pinsBySide.right),
      top: serializeSide(board.pinsBySide.top),
      bottom: serializeSide(board.pinsBySide.bottom),
    },
  };
}

export interface VoltageRange {
  min: number;
  max: number;
  raw: string;
}

export interface NormalizedPin {
  id: string;
  boardId: string;
  ref: string;
  label: string;
  side: PinSide;
  index: number;
  role: PinRole;
  voltage: VoltageRange | null;
  row?: string;
  unused: boolean;
  note?: string;
  aliases: string[];
}

export interface NormalizedBoard {
  id: string;
  uartRoles?: BoardSpec["uartRoles"];
  iconId?: string;
  catalogId?: string;
  template?: string;
  name: string;
  subtitle?: string;
  kind: BoardKind;
  visual: BoardVisual;
  sizeMode?: BoardSizeMode;
  rotation?: BoardSpec["rotation"];
  customWidth?: number;
  customHeight?: number;
  voltage: VoltageRange | null;
  value?: string;
  props?: Record<string, string | number | boolean>;
  powerProfile?: PowerProfile | null;
  behaviorProgram?:BehaviorProgram;
  polarized: boolean;
  color?: string;
  position: BoardPositionHint;
  pinsBySide: Record<PinSide, NormalizedPin[]>;
  pins: NormalizedPin[];
}

export interface NormalizedWire {
  electrical?: WireElectrical;
  id: string;
  /** Deterministic key used to preserve checklist/color state across spec edits */
  stableKey: string;
  fromRef: string;
  toRef: string;
  fromBoardId: string;
  fromPinId: string;
  toBoardId: string;
  toPinId: string;
  color?: string;
  inferredPresetId: string | null;
  groups: string[];
  isPower: boolean;
  label?: string;
  note?: string;
}

export interface NormalizedDiagram {
  version: string;
  id: string;
  title: string;
  description?: string;
  canvasGroups?: CanvasGroup[];
  boards: NormalizedBoard[];
  wires: NormalizedWire[];
  boardMap: Map<string, NormalizedBoard>;
  pinMap: Map<string, NormalizedPin>;
  /** Auto-generated filter tabs: ["All", "Power First", ...module/group tabs] */
  tabs: string[];
}

export function parseVoltageRange(raw: string | undefined): VoltageRange | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  const rangeMatch = cleaned.match(/([+-]?\d+(?:\.\d+)?)\s*V?\s*(?:-|–|to|~)\s*([+-]?\d+(?:\.\d+)?)\s*V?/i);
  if (rangeMatch && rangeMatch[1] && rangeMatch[2]) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (!Number.isNaN(a) && !Number.isNaN(b)) {
      return { min: Math.min(a, b), max: Math.max(a, b), raw: cleaned };
    }
  }
  const singleMatch = cleaned.match(/([+-]?\d+(?:\.\d+)?)\s*V\b/i) ?? cleaned.match(/\b(3V3|5V0|1V8)\b/i);
  if (singleMatch && singleMatch[1]) {
    const token = singleMatch[1].toUpperCase();
    const numeric =
      token === "3V3" ? 3.3 : token === "5V0" ? 5.0 : token === "1V8" ? 1.8 : Number(token);
    if (!Number.isNaN(numeric)) {
      return { min: numeric, max: numeric, raw: cleaned };
    }
  }
  return null;
}

export function inferPinRole(label: string, aliases: string[] = []): PinRole {
  const joined = [label, ...aliases].join(" ").toUpperCase();
  if (/\b(USB|USB_PWR|USB_PORT|USB_5V|USB-C|MICRO_USB)\b/.test(joined)) return "usb_power";
  if (/\b(DC_IN|DC_OUT|BARREL|DC_JACK|JACK_IN)\b/.test(joined)) return "barrel_power";
  if (/\b(GND|AGND|DGND|VSS|GROUND)\b/.test(joined)) return "gnd";
  if (/\b(3V3|3\.3V|VDD_3V3|VCC_3V3)\b/.test(joined)) return "power_3v3";
  if (/\b(5V|5\.0V|VBUS|VCC_5V)\b/.test(joined)) return "power_5v";
  if (/\b(VIN|VBAT|RAW)\b/.test(joined)) return "power_vin";
  if (/\b(VCC|VDD|PWR|POWER)\b/.test(joined)) return "power_vcc";
  if (/\b(SDA|I2C_SDA)\b/.test(joined)) return "i2c_sda";
  if (/\b(SCL|I2C_SCL)\b/.test(joined)) return "i2c_scl";
  if (/\b(MOSI|SDI|DIN|COPI)\b/.test(joined)) return "spi_mosi";
  if (/\b(MISO|SDO|DOUT|CIPO)\b/.test(joined)) return "spi_miso";
  if (/\b(SCK|SCLK|SPI_CLK|CLK)\b/.test(joined)) return "spi_sck";
  if (/\b(CS|SS|NCS|NSS|CE0|CE1|TFT_CS|SD_CS)\b/.test(joined)) return "spi_cs";
  if (/\b(TX|TXD|UART_TX|TX0|TX1|TX2)\b/.test(joined)) return "uart_tx";
  if (/\b(RX|RXD|UART_RX|RX0|RX1|RX2)\b/.test(joined)) return "uart_rx";
  if (/\b(ADC|AIN|A[0-9]|A1[0-5]|ANALOG)\b/.test(joined)) return "analog";
  if (/\b(PWM)\b/.test(joined)) return "pwm";
  if (/\b(GPIO\d*|IO\d+|D\d+|P\d+|GP\d+|RST|RESET|DC|BL|LED|INT|IRQ|EN)\b/.test(joined)) {
    return "gpio";
  }
  return "other";
}

export function isPowerRole(role: PinRole): boolean {
  return (
    role === "power_5v" ||
    role === "power_3v3" ||
    role === "power_vin" ||
    role === "power_vcc" ||
    role === "usb_power" ||
    role === "barrel_power" ||
    role === "gnd"
  );
}

/** Shared canonical-ID / case-insensitive alias matching for wiring and edits. */
export function resolveBoardPin(
  board: NormalizedBoard,
  pinToken: string,
  pinMap?: ReadonlyMap<string, NormalizedPin>,
): NormalizedPin | undefined {
  const exact = pinMap?.get(`${board.id}.${pinToken}`) ?? board.pins.find(p => p.id === pinToken);
  if (exact) return exact;
  const upper = pinToken.toUpperCase();
  return board.pins.find(p => p.id.toUpperCase() === upper) ??
    board.pins.find(p => p.aliases.some(a => a.toUpperCase() === upper));
}

export function parsePinRef(ref: string): { boardId: string; pinId: string } {
  const sepIndex = ref.includes(".") ? ref.indexOf(".") : ref.indexOf(":");
  if (sepIndex <= 0 || sepIndex === ref.length - 1) {
    throw new Error(
      `Invalid pin reference "${ref}". Expected format "boardId.pinId" (for example, "esp32.3V3").`,
    );
  }
  return {
    boardId: ref.slice(0, sepIndex).trim(),
    pinId: ref.slice(sepIndex + 1).trim(),
  };
}

/** Resolve a user-entered reference using the same precedence as imported wires. */
export function resolvePinRef(diagram: NormalizedDiagram, ref: string): NormalizedPin | undefined {
  const exact = diagram.pinMap.get(ref);
  if (exact) return exact;
  const { boardId, pinId } = parsePinRef(ref);
  const board = diagram.boardMap.get(boardId);
  return board && resolveBoardPin(board, pinId, diagram.pinMap);
}

function stableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function normalizeWiringSpec(raw: unknown): NormalizedDiagram {
  const parsed = WiringSpecSchema.parse(raw);

  const boardMap = new Map<string, NormalizedBoard>();
  const pinMap = new Map<string, NormalizedPin>();
  const boards: NormalizedBoard[] = [];
  let catalogDefaults: Map<string, Omit<BoardSpec, "id">> | undefined;

  for (const inputBoard of parsed.boards) {
    // A catalog ID discovered through MCP must instantiate the same preset as
    // Add Part. Explicit manufacturer templates keep precedence over palette IDs.
    const palette = inputBoard.catalogId && !inputBoard.template
      ? (catalogDefaults ??= new Map(getAllComponentTemplates().map(item => [item.templateId, item.spec]))).get(inputBoard.catalogId)
      : undefined;
    const dbEntry = getBoardDatabaseEntry(inputBoard.template ?? palette?.template);
    const defaults = palette || dbEntry ? { ...palette, ...dbEntry?.spec,
      props: palette?.props || dbEntry?.spec.props ? { ...palette?.props, ...dbEntry?.spec.props } : undefined } : undefined;
    const effectiveProfile = inputBoard.powerProfile === undefined ? defaults?.powerProfile : inputBoard.powerProfile;
    const rawBoard: typeof inputBoard = {
      ...inputBoard,
      ...defaults,
      ...Object.fromEntries(Object.entries(inputBoard).filter(([, value]) => value !== undefined)),
      props: defaults?.props || inputBoard.props ? { ...defaults?.props, ...inputBoard.props } : undefined,
      powerProfile: effectiveProfile == null ? effectiveProfile : PowerProfileSchema.parse(effectiveProfile),
      behaviorProgram:(inputBoard.behaviorProgram??defaults?.behaviorProgram)===undefined?undefined:BehaviorProgramSchema.parse(inputBoard.behaviorProgram??defaults?.behaviorProgram),
      position: inputBoard.position === "auto" ? defaults?.position ?? "auto" : inputBoard.position,
    };
    if (boardMap.has(rawBoard.id)) {
      throw new Error(`Duplicate board id "${rawBoard.id}". Board IDs must be unique.`);
    }

    const resolvedKind =
      rawBoard.kind !== "module" || !defaults ? rawBoard.kind : (defaults.kind ?? rawBoard.kind);
    const resolvedVisual =
      rawBoard.visual !== "auto" || !defaults ? rawBoard.visual : (defaults.visual ?? rawBoard.visual);
    const boardVoltage = parseVoltageRange(rawBoard.voltage ?? dbEntry?.spec.voltage);
    const pinsBySide: Record<PinSide, NormalizedPin[]> = {
      left: [],
      right: [],
      top: [],
      bottom: [],
    };
    const boardPins: NormalizedPin[] = [];

    const rawDefaultPins =
      rawBoard.pins ?? dbEntry?.spec.pins ?? getDefaultPinsForKind(resolvedKind) ?? {};
    // Dynamically match a PSU's default positive pin label/role to its configured output voltage
    let effectivePins = rawDefaultPins;
    if (!rawBoard.pins && resolvedKind === "psu") {
      const psuV =
        typeof rawBoard.props?.outputVoltageV === "number" && rawBoard.props.outputVoltageV > 0
          ? rawBoard.props.outputVoltageV
          : boardVoltage?.max;
      if (psuV && Math.abs(psuV - 5) > 0.05) {
        effectivePins = {
          right: [
            {
              id: "V5",
              label: `+${psuV}V`,
              role: psuV <= 3.6 ? "power_3v3" : "power_vcc",
              voltage: `${psuV}V`,
              aliases: ["VOUT", "VCC", "+", `${psuV}V`],
            },
            { id: "GND", label: "GND", role: "gnd", aliases: ["-", "NEG"] },
          ],
        };
      }
    }
    const displayName =
      rawBoard.name?.trim() ||
      dbEntry?.spec.name ||
      (rawBoard.value ? `${rawBoard.value} ${resolvedKind}` : rawBoard.id);
    const resolvedSubtitle = rawBoard.subtitle ?? dbEntry?.spec.subtitle;

    const sides: PinSide[] = ["left", "right", "top", "bottom"];
    for (const side of sides) {
      const sidePins = effectivePins[side] ?? [];
      sidePins.forEach((rawPin, index) => {
        const pinObj =
          typeof rawPin === "string"
            ? { id: rawPin, label: rawPin }
            : { ...rawPin, label: rawPin.label ?? rawPin.id };

        const ref = `${rawBoard.id}.${pinObj.id}`;
        if (pinMap.has(ref)) {
          throw new Error(
            `Duplicate pin id "${pinObj.id}" on board "${rawBoard.id}". Give duplicate pins unique IDs (e.g. "GND_1", "GND_2") with the same label.`,
          );
        }

        const aliases = pinObj.aliases ?? [];
        const role = pinObj.role ?? inferPinRole(pinObj.label, aliases);
        const channel = getPsuChannel({ kind: resolvedKind, props: rawBoard.props }, pinObj.id);
        if (channel) {
          pinObj.voltage = `${channel.voltageV}V`;
          if (pinObj.id === "V5") pinObj.role = "power_vcc";
        }
        const pinVoltage =
          parseVoltageRange(pinObj.voltage) ??
          (role === "power_3v3"
            ? { min: 3.3, max: 3.3, raw: "3.3V" }
            : role === "power_5v"
              ? { min: 5, max: 5, raw: "5V" }
              : null);

        const normalizedPin: NormalizedPin = {
          id: pinObj.id,
          boardId: rawBoard.id,
          ref,
          label: pinObj.label,
          side,
          index,
          role,
          voltage: pinVoltage,
          row: pinObj.row,
          unused: Boolean(pinObj.unused),
          note: pinObj.note,
          aliases,
        };

        pinsBySide[side].push(normalizedPin);
        boardPins.push(normalizedPin);
        pinMap.set(ref, normalizedPin);
      });
    }

    // Assign only generic GPIOs. A typo or an attempt to repurpose a supply
    // must never silently suppress a safety check.
    for (const [id, role] of Object.entries(rawBoard.uartRoles ?? {})) {
      const pin = pinMap.get(`${rawBoard.id}.${id}`);
      if (!pin || pin.boardId !== rawBoard.id || pin.role !== "gpio") {
        throw new Error(`Invalid UART assignment for ${rawBoard.id}.${id}. Use the exact ID of a GPIO pin.`);
      }
      pin.role = role;
    }

    const normalizedBoard: NormalizedBoard = {
      uartRoles: rawBoard.uartRoles,
      id: rawBoard.id,
      catalogId: rawBoard.catalogId,
      iconId: rawBoard.iconId,
      template: dbEntry?.id ?? rawBoard.template,
      name: displayName,
      subtitle: resolvedSubtitle,
      kind: resolvedKind,
      visual: resolvedVisual,
      sizeMode: rawBoard.sizeMode,
      rotation: rawBoard.rotation,
      customWidth: rawBoard.width,
      customHeight: rawBoard.height,
      voltage: boardVoltage,
      value: rawBoard.value,
      props: rawBoard.props ? { ...rawBoard.props } : undefined,
      powerProfile: rawBoard.powerProfile,
      behaviorProgram:rawBoard.behaviorProgram===undefined?undefined:BehaviorProgramSchema.parse(rawBoard.behaviorProgram),
      polarized: Boolean(
        rawBoard.polarized ??
          (resolvedKind === "led" || resolvedKind === "diode"),
      ),
      color: rawBoard.color,
      position: rawBoard.position,
      pinsBySide,
      pins: boardPins,
    };

    if (normalizedBoard.powerProfile === undefined) {
      const declaration = getPartDefinition(normalizedBoard)?.power?.profile;
      const inherited = typeof declaration === "function" ? declaration(normalizedBoard) : declaration;
      if (inherited !== undefined) normalizedBoard.powerProfile = inherited === null ? null : PowerProfileSchema.parse(inherited);
    }
    const profileErrors = validatePowerProfileForPins(normalizedBoard.powerProfile, boardPins);
    profileErrors.push(...validateBehaviorProgram(normalizedBoard));
    if (profileErrors.length) throw new Error(`Invalid power profile on ${normalizedBoard.id}: ${profileErrors.join(" ")}`);

    if (!normalizedBoard.powerProfile && (normalizedBoard.kind === "psu" || normalizedBoard.kind === "battery") &&
      !getPartSimulation(normalizedBoard) && normalizedBoard.props && Object.prototype.hasOwnProperty.call(normalizedBoard.props, "internalResistanceOhms")) {
      const rawResistance = normalizedBoard.props.internalResistanceOhms;
      const resistance = typeof rawResistance === "number" ? rawResistance :
        typeof rawResistance === "string" && rawResistance.trim() ? Number(rawResistance) : NaN;
      if (!Number.isFinite(resistance) || resistance < 0.001 || resistance > 1e6) {
        throw new Error(`Invalid source impedance on ${normalizedBoard.id}: internalResistanceOhms must be a finite number from 0.001 to 1000000 ohms.`);
      }
    }

    for (const source of getPartPowerSources(normalizedBoard)) {
      const pin = boardPins.find(pin => pin.id === source.pinId);
      if (!pin) throw new Error(`Power source on ${normalizedBoard.kind} references missing terminal ${source.pinId}`);
      if (!Number.isFinite(source.voltageV)) throw new Error(`Invalid power source voltage on ${normalizedBoard.kind}`);
      const range=source.voltageRange??{min:source.voltageV,max:source.voltageV};
      pin.voltage = { ...range, raw: range.min===range.max?`${source.voltageV}V`:`${range.min}V–${range.max}V` };
    }

    boards.push(normalizedBoard);
    boardMap.set(normalizedBoard.id, normalizedBoard);
  }

  const wires: NormalizedWire[] = [];
  const wireKeyCounts = new Map<string, number>();
  const usedWireIds = new Set<string>();
  const groupSet = new Set<string>();

  parsed.wires.forEach((rawWire, index) => {
    const fromParsed = parsePinRef(rawWire.from);
    const toParsed = parsePinRef(rawWire.to);

    const fromBoard = boardMap.get(fromParsed.boardId);
    if (!fromBoard) {
      throw new Error(
        `Wire #${index + 1} references unknown board "${fromParsed.boardId}" in "${rawWire.from}". Available boards: ${boards.map((b) => b.id).join(", ")}.`,
      );
    }
    const toBoard = boardMap.get(toParsed.boardId);
    if (!toBoard) {
      throw new Error(
        `Wire #${index + 1} references unknown board "${toParsed.boardId}" in "${rawWire.to}". Available boards: ${boards.map((b) => b.id).join(", ")}.`,
      );
    }


    const fromPin = resolveBoardPin(fromBoard, fromParsed.pinId, pinMap);
    if (!fromPin) {
      throw new Error(
        `Wire #${index + 1} references unknown pin "${fromParsed.pinId}" on board "${fromParsed.boardId}". Available pins: ${fromBoard.pins.map((p) => p.id).join(", ")}.`,
      );
    }
    const toPin = resolveBoardPin(toBoard, toParsed.pinId, pinMap);
    if (!toPin) {
      throw new Error(
        `Wire #${index + 1} references unknown pin "${toParsed.pinId}" on board "${toParsed.boardId}". Available pins: ${toBoard.pins.map((p) => p.id).join(", ")}.`,
      );
    }
    const fromRef = fromPin.ref;
    const toRef = toPin.ref;
    if (fromRef === toRef) {
      throw new Error(
        `Wire #${index + 1} connects pin "${fromRef}" to itself (self-loop wire is invalid).`,
      );
    }

    const baseKey = [fromRef, toRef].sort().join("--");
    const count = wireKeyCounts.get(baseKey) ?? 0;
    wireKeyCounts.set(baseKey, count + 1);
    const stableKey = count === 0 ? baseKey : `${baseKey}#${count + 1}`;

    const baseId = rawWire.id ?? `w${index + 1}`;
    let id = baseId;
    let suffix = index + 1;
    while (usedWireIds.has(id)) id = `${baseId}_${suffix++}`;
    usedWireIds.add(id);

    const isPower =
      isPowerRole(fromPin.role) ||
      isPowerRole(toPin.role) ||
      (rawWire.groups ?? []).some((g) => /^power$/i.test(g.trim()));

    const inferredPresetId = inferSemanticPresetId([
      fromPin.label,
      ...fromPin.aliases,
      toPin.label,
      ...toPin.aliases,
      fromPin.role.replace("_", " "),
      toPin.role.replace("_", " "),
      rawWire.label ?? "",
    ]);

    const groups: string[] = [];
    const seenGroups = new Set<string>();
    const addGroup = (g: string) => {
      const cleaned = g.trim();
      if (!cleaned) return;
      const lower = cleaned.toLowerCase();
      if (seenGroups.has(lower)) return;
      seenGroups.add(lower);
      groups.push(cleaned);
      if (lower !== "all" && lower !== "power first") {
        groupSet.add(cleaned);
      }
    };

    if (rawWire.groups && rawWire.groups.length > 0) {
      for (const g of rawWire.groups) addGroup(g);
    } else {
      if (isPower) addGroup("Power");
      if (!isPartController(fromBoard) && fromBoard.kind !== "rail") {
        addGroup(fromBoard.name);
      }
      if (!isPartController(toBoard) && toBoard.kind !== "rail") {
        addGroup(toBoard.name);
      }
    }

    if (isPower && !seenGroups.has("power")) {
      addGroup("Power");
    }

    wires.push({
      id,
      stableKey,
      fromRef,
      toRef,
      fromBoardId: fromBoard.id,
      fromPinId: fromPin.id,
      toBoardId: toBoard.id,
      toPinId: toPin.id,
      color: rawWire.color,
      inferredPresetId,
      groups,
      isPower,
      label: rawWire.label,
      note: rawWire.note,
      electrical: rawWire.electrical,
    });
  });

  const hasPowerWires = wires.some((w) => w.isPower);
  const tabs: string[] = ["All"];
  if (hasPowerWires) tabs.push("Power First");
  for (const g of groupSet) {
    if (g.toLowerCase() === "power" && hasPowerWires) continue;
    tabs.push(g);
  }

  const diagramId =
    parsed.id ??
    `jb_${stableHash(`${parsed.title}|${boards.map((b) => b.id).sort().join(",")}`)}`;

  const groupIds = new Set<string>(), groupedBoards = new Set<string>();
  for (const group of parsed.canvasGroups ?? []) {
    if (groupIds.has(group.id)) throw new Error(`Duplicate canvas group: ${group.id}`);
    groupIds.add(group.id);
    for (const id of group.boardIds) {
      if (!boardMap.has(id)) throw new Error(`Canvas group ${group.id}: unknown board ${id}`);
      if (groupedBoards.has(id)) throw new Error(`Board ${id} belongs to more than one canvas group or is repeated`);
      groupedBoards.add(id);
    }
  }

  return {
    version: parsed.version,
    id: diagramId,
    title: parsed.title,
    description: parsed.description,
    ...(parsed.canvasGroups ? { canvasGroups: parsed.canvasGroups } : {}),
    boards,
    wires,
    boardMap,
    pinMap,
    tabs,
  };
}
