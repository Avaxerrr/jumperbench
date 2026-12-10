import type {
  BoardDatabaseEntry,
  BoardElectricalSpec,
  BoardVisual,
  PinProfileEntry,
} from "./database/types.js";
import { BUILTIN_BOARDS } from "./parts/boards/index.js";

const DB_BY_ID = new Map<string, BoardDatabaseEntry>(
  BUILTIN_BOARDS.map((entry) => [entry.id.toLowerCase(), entry]),
);

export function registerBoardDatabaseEntry(entry: BoardDatabaseEntry, options: { replace?: boolean } = {}): void {
  if (!entry.id.trim()) throw new Error("Board template ID is required");
  if (DB_BY_ID.has(entry.id.toLowerCase()) && !options.replace) throw new Error(`Board template already registered: ${entry.id}`);
  DB_BY_ID.set(entry.id.toLowerCase(), entry);
}

export function getBoardDatabaseEntry(templateId: string | undefined): BoardDatabaseEntry | null {
  if (!templateId) return null;
  return DB_BY_ID.get(templateId.trim().toLowerCase()) ?? null;
}

export function listBoardDatabaseEntries(): BoardDatabaseEntry[] {
  return [...DB_BY_ID.values()];
}

export type { BoardDatabaseEntry, BoardElectricalSpec, BoardVisual, PinProfileEntry };

export type { FirmwarePinMapping, BoardFirmwareMapping } from "./database/types.js";
