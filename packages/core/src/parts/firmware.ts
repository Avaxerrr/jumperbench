import type { NormalizedBoard } from "../schema.js";
import type { PartConnections } from "./types.js";
import { getPartBonds, getPartDefinition } from "./registry.js";

/** Firmware paths are explicit and independent of DC conduction or visual trace. */
export function getPartFirmwareConnections(board: NormalizedBoard): PartConnections {
  const policy = getPartDefinition(board)?.firmwarePassThrough;
  if (typeof policy === "function") return [...getPartBonds(board), ...policy(board)];
  return [...getPartBonds(board), ...(policy === true && board.pins.length === 2 ? [[board.pins[0]!.id, board.pins[1]!.id] as const] : [])];
}
