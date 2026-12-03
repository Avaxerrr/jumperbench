import type {
  BoardDatabaseEntry,
  BoardElectricalSpec,
  BoardVisual,
  PinProfileEntry,
} from "./database/types.js";
import { MCU_DATABASE_ENTRIES } from "./database/mcus.js";
import { MODULE_DATABASE_ENTRIES } from "./database/modules.js";

const BUILTIN_BOARD_DATABASE: readonly BoardDatabaseEntry[] = [
  ...MCU_DATABASE_ENTRIES,
  ...MODULE_DATABASE_ENTRIES,
];

const DB_BY_ID = new Map<string, BoardDatabaseEntry>(
  BUILTIN_BOARD_DATABASE.map((entry) => [entry.id.toLowerCase(), entry]),
);

export function registerBoardDatabaseEntry(entry: BoardDatabaseEntry): void {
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
