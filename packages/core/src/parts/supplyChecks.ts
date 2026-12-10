import type { NormalizedDiagram } from "../schema.js";
import { isPowerRole } from "../schema.js";
import type { SimulationInputState } from "../simulate.js";
import { buildPowerGraph } from "./connectivity.js";
import { buildSourceReferences } from "./sourceReferences.js";
import { getPartCableReturn, resolvePartPowerSource } from "./power.js";

/** Check end-to-end supply paths, including new connectors and proposed connections. */
export function findSupplyVoltageMismatches(diagram: NormalizedDiagram, input: SimulationInputState, proposed?: readonly [string, string]) {
  const graph = buildPowerGraph(diagram, input);
  const references = buildSourceReferences(diagram, input, proposed);
  const existingReferences=proposed?buildSourceReferences(diagram,input):references;
  if (proposed) graph.connect(proposed[0], proposed[1], "__proposed__");
  const mismatches: Array<{ key: string; message: string; boardIds: string[]; wireIds: string[] }> = [];
  const seen = new Set<string>();
  for (const board of diagram.boards) for (const source of board.pins) {
    // Fixed header rail labels remain voltage references even on an unpowered
    // wiring-only board. This does not create a simulation or budget source.
    const fixedRail = (source.role === "power_3v3" || source.role === "power_5v") && source.voltage?.min === source.voltage?.max && source.voltage;
    const output = resolvePartPowerSource(board, source.id) ?? (fixedRail ? { voltageV: fixedRail.max, label: `${board.name} ${source.label} (header reference)` } : null);
    if (!output) continue;
    const path = graph.walk([source.ref]);
    for (const ref of path.refs) {
      const target = diagram.pinMap.get(ref)!;
      // A header rail can overvolt a signal on the same controller too.
      if (target.ref === source.ref) continue;
      const targetBoard = diagram.boardMap.get(target.boardId)!;
      const targetOutput=resolvePartPowerSource(targetBoard,target.id);
      const range = targetOutput?{min:targetOutput.voltageV,max:targetOutput.voltageV,raw:`${targetOutput.voltageV}V declared output`}:target.voltage ?? (isPowerRole(target.role) && target.role !== "gnd" ? targetBoard.voltage : null);
      const sourceReturn = getPartCableReturn(board, source.id), targetReturn = getPartCableReturn(targetBoard, target.id);
      // Tying two unlike regulated outputs must not invent a return offset that
      // makes their voltage disagreement disappear. Only established reference
      // connections can justify a series/offset interpretation of a new wire.
      const offsets=targetOutput?existingReferences:references;
      const offset = sourceReturn && targetReturn ? offsets.difference(sourceReturn.ref, targetReturn.ref) : null;
      const voltageV = output.voltageV + (offset ?? 0);
      const epsilon = Math.max(1, Math.abs(voltageV)) * 1e-7;
      if (!range || voltageV >= range.min - epsilon && voltageV <= range.max + epsilon) continue;
      const key = JSON.stringify([source.ref, target.ref].sort());
      if (seen.has(key)) continue;
      seen.add(key);
      mismatches.push({ key,
        message: `${output.label ?? board.name + " " + source.label} supplies ${Number(voltageV.toFixed(6))}V relative to the target return; ${targetBoard.name} ${target.label} requires ${range.raw}.`,
        boardIds: [...new Set([board.id, targetBoard.id])], wireIds: [...path.wireIds] });
    }
  }
  return mismatches;
}
