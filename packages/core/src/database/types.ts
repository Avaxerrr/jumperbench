import type {
  BoardProfile,
  PinCapabilityCategory,
  PinCapabilityTag,
  PinProfileEntry,
} from "../boardProfiles.js";
import type { BoardSpec, BoardVisual, PinInput } from "../schema.js";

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
