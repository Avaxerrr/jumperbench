import type {
  BoardProfile,
  PinCapabilityCategory,
  PinCapabilityTag,
  PinProfileEntry,
} from "../boardProfiles.js";
import type { BoardSpec, BoardVisual, PinInput } from "../schema.js";

export interface BoardElectricalSpec {
  /** Typical steady-state operating supply current in mA (datasheet value). */
  typicalMa: number;
  /** Worst-case / peak supply current in mA (e.g., Wi-Fi TX burst, relay coil, servo stall). */
  peakMa: number;
  /** Safe continuous output current available on onboard regulator / USB power output pins (in mA). */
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

export interface BoardDatabaseEntry {
  /** Exact manufacturer-scoped revision key, e.g. "espressif/esp32-s3-devkitc-1-n16r8" */
  id: string;
  manufacturer: string;
  model: string;
  revision: string;
  sku?: string;
  datasheetUrl?: string;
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
