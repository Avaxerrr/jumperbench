import type { NormalizedBoard } from "../schema.js";
/** Legacy built-in polarized packages use these named electrodes. Custom policies can use any IDs. */
export function hasNamedPolarityPair(board: Pick<NormalizedBoard, "pins">): boolean {
    const ids = new Set(board.pins.map(pin => pin.id.toUpperCase()));
    return (ids.has("A") && ids.has("K")) || (ids.has("POS") && ids.has("NEG"));
}
