/** Compatibility facade for physical package illustrations and terminal ordering. */
export { renderPhysicalComponent } from "./parts/physicalPackages.js";
import { getPartDefinition } from "./parts/registry.js";
import type { NormalizedBoard } from "./schema.js";
export function getThreeLeadTerminalOrder(board: NormalizedBoard) { const policy = getPartDefinition(board)?.terminals; return policy?.layout === "three-lead" ? policy.order?.(board) ?? null : null; }
export function getTwoLeadTerminalOrder(board: NormalizedBoard) { const policy = getPartDefinition(board)?.terminals; return policy?.layout === "two-lead" ? policy.order?.(board) ?? null : null; }
