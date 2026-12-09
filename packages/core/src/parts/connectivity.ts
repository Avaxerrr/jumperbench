import type { NormalizedBoard, NormalizedDiagram } from "../schema.js";
import type { SimulationInputState } from "../simulate.js";
import type { PartConnections } from "./types.js";
import { getPartBonds, getPartSimulation } from "./registry.js";
import { getPartCableReturn, getPartPowerConnections, getControllerRailConnections } from "./power.js";
import { getPartFirmwareConnections } from "./firmware.js";

/** Terminal identity is preserved across all graph consumers. Internal edges never invent wires. */
export function createTerminalGraph(diagram: NormalizedDiagram) {
  const adjacency = new Map<string, Array<{ ref: string; wireId?: string }>>();
  const connect = (a: string, b: string, wireId?: string) => {
    if (!diagram.pinMap.has(a) || !diagram.pinMap.has(b)) throw new Error(`Connection references missing terminal ${a}, ${b}`);
    adjacency.set(a, [...(adjacency.get(a) ?? []), { ref: b, wireId }]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), { ref: a, wireId }]);
  };
  const walk = (starts: readonly string[], accepts: (ref: string) => boolean = () => true) => {
    const refs = new Set<string>(), wireIds = new Set<string>(), queue = [...starts];
    for (let i = 0; i < queue.length; i++) {
      const ref = queue[i]!;
      if (refs.has(ref) || !accepts(ref)) continue;
      refs.add(ref);
      for (const next of adjacency.get(ref) ?? []) {
        if (!accepts(next.ref)) continue;
        if (next.wireId) wireIds.add(next.wireId);
        if (!refs.has(next.ref)) queue.push(next.ref);
      }
    }
    return { refs, wireIds };
  };
  return { connect, walk };
}

export function buildFirmwareGraph(diagram: NormalizedDiagram) {
  const graph = createTerminalGraph(diagram);
  for (const wire of diagram.wires) graph.connect(wire.fromRef, wire.toRef, wire.id);
  for (const board of diagram.boards) for (const [a, b] of getPartFirmwareConnections(board)) graph.connect(`${board.id}.${a}`, `${board.id}.${b}`);
  return graph;
}

/** Explicit models own meter continuity; shared models retain their historical ground/rail buses. */
export function getPartContinuityConnections(board: NormalizedBoard, input: SimulationInputState): PartConnections {
  const model = getPartSimulation(board);
  if (model) return [...getPartBonds(board), ...(model.continuity?.(board, input) ?? [])];
  const pairs: Array<readonly [string, string]> = [...getPartBonds(board), ...getControllerRailConnections(board)];
  const join = (pins: NormalizedBoard["pins"]) => { for (const pin of pins.slice(1)) pairs.push([pins[0]!.id, pin.id]); };
  join(board.pins.filter(pin => pin.role === "gnd"));
  if (board.kind === "rail") join(board.pins.filter(pin => pin.role !== "gnd"));
  return pairs;
}

export function buildContinuityGraph(diagram: NormalizedDiagram, input: SimulationInputState) {
  const graph = createTerminalGraph(diagram);
  for (const wire of diagram.wires) {
    graph.connect(wire.fromRef, wire.toRef, wire.id);
    const a = diagram.pinMap.get(wire.fromRef)!, b = diagram.pinMap.get(wire.toRef)!;
    if (a.role === b.role && (a.role === "usb_power" || a.role === "barrel_power")) {
      const ga = getPartCableReturn(diagram.boardMap.get(a.boardId)!, a.id);
      const gb = getPartCableReturn(diagram.boardMap.get(b.boardId)!, b.id);
      if (ga && gb) graph.connect(ga.ref, gb.ref);
    }
  }
  for (const board of diagram.boards) for (const [a, b] of getPartContinuityConnections(board, input)) graph.connect(`${board.id}.${a}`, `${board.id}.${b}`);
  return graph;
}

/** Budgets and voltage checks share the same declared conductive supply topology. */
export function buildPowerGraph(diagram: NormalizedDiagram, input: SimulationInputState) {
  const graph = createTerminalGraph(diagram);
  for (const wire of diagram.wires) {
    const a = diagram.pinMap.get(wire.fromRef)!, b = diagram.pinMap.get(wire.toRef)!;
    if (a.role === "gnd" || b.role === "gnd") continue;
    if (a.role === "usb_power" && b.role === "usb_power" && [a, b].some(pin =>
      diagram.boardMap.get(pin.boardId)?.kind === "mcu" && !getPartSimulation(diagram.boardMap.get(pin.boardId)!) && input.mcuUsbPower?.[pin.boardId] === false)) continue;
    graph.connect(wire.fromRef, wire.toRef, wire.id);
  }
  for (const board of diagram.boards) for (const [a, b] of getPartPowerConnections(board, input)) graph.connect(`${board.id}.${a}`, `${board.id}.${b}`);
  return graph;
}
