import type { ComponentDefinition, PartSimulationModel } from "../parts/types.js";
import type {
  BoardProfile,
  PinCapabilityCategory,
  PinCapabilityTag,
  PinProfileEntry,
} from "../boardProfiles.js";
import type { BoardSpec, BoardVisual, PinInput } from "../schema.js";

export interface BoardElectricalSpec {
  /** Basis of the current figures and rail limits below. Omitted retains legacy documented ratings. */
  ratingBasis?: "documented" | "estimate";
  /** Typical steady-state operating supply current in mA, with provenance given by ratingBasis. */
  typicalMa?: number;
  /** Worst-case / peak supply current in mA (e.g., Wi-Fi TX burst, relay coil, servo stall). */
  peakMa?: number;
  /** Output current limit in mA; estimates are planning assumptions, not verified safe ratings. */
  railOutputMaxMa?: {
    "3v3"?: number;
    "5v"?: number;
  };
  /** Whether the board has a physical USB port that can power it (true for standard dev boards; false for bare chips). */
  hasUsbPower?: boolean;
  /** Default 7-bit I2C hex address (e.g., "0x3C", "0x68", "0x76"). */
  defaultI2cAddress?: string;
  /** Alternate selectable I2C address via pin/jumper (e.g., "0x3D", "0x69", "0x77"). */
  altI2cAddress?: string;
  /** Plain-English hint on how to switch to the alternate I2C address. */
  i2cAddrHint?: string;
}

export interface FirmwarePinMapping { arduino: string; micropython: string; circuitpython: string }
export interface BoardFirmwareMapping {
  family: "arduino" | "rp2040" | "esp32" | "generic";
  /** Exact pin IDs override family conventions; aliases remain display metadata. */
  pins?: Record<string, FirmwarePinMapping>;
}
export interface BoardDatabaseEntry {
  /** Optional model-specific properties and behavior; kind-level defaults are inherited. */
  definition?: Pick<Partial<ComponentDefinition>, "guide" | "hydrateProps" | "formatValue" | "propertyPatch" | "controls" | "safety" | "safetyRules" | "icon" | "trace" | "terminals" | "power" | "measure" | "minHeight" | "pinPitch" | "mechanical" | "firmwarePassThrough" | "firmwareTarget" | "controller" | "firmwareExport" | "bonds">;
  firmware?: BoardFirmwareMapping;
  /** Optional physical device adapter; catalog presence alone does not enable hardware. */
  hardware?: { adapterId: string };
  simulation?: PartSimulationModel;
  /** Exact manufacturer-scoped revision key, e.g. "espressif/esp32-s3-devkitc-1-n16r8" */
  id: string;
  manufacturer: string;
  catalogCategory?: import("../parts/types.js").PartCategory;
  model: string;
  revision: string;
  sku?: string;
  datasheetUrl?: string;
  /** Additional discovery terms; these never change pin identity or electrical behavior. */
  searchTerms?: readonly string[];
  /** Explicit power-model scope where a passive wiring simulation could otherwise look like a complete device model. */
  powerSupport?: { scope: "dc" | "partial-dc" | "passive-only" | "ratings-only" | "reference"; detail: string; sources?: readonly string[] };
  /** Short silkscreen badge shown on the board silhouette (e.g. "XIAO-ESP32C3", "N16R8") */
  silkscreenModel: string;
  /** Datasheet-grounded electrical ratings (current draw, rail limits, I2C address). */
  electrical?: BoardElectricalSpec;
  /** Ready-to-use BoardSpec (without instance `id`) */
  spec: Omit<BoardSpec, "id">;
  /** Self-contained manufacturer datasheet & color-coded pin capability profile */
  profile: BoardProfile;
}

export function tag(label: string, category: PinCapabilityCategory): PinCapabilityTag {
  return { label, category };
}

export function pin(
  id: string,
  label: string,
  extra: Partial<Exclude<PinInput, string>> = {},
): Exclude<PinInput, string> {
  return { id, label, ...extra };
}

export type { BoardVisual, PinProfileEntry };
