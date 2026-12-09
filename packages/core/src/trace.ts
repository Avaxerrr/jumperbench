import { getPartBonds, getPartDefinition } from "./parts/registry.js";
import type { NormalizedBoard, NormalizedDiagram } from "./schema.js";
import type { PartConnections } from "./parts/types.js";

export interface NetTraceResult {
  startPinRef: string;
  wireIds: Set<string>;
  pinRefs: Set<string>;
  boardIds: Set<string>;
  throughPassives: boolean;
}

/** Local terminal IDs; visual tracing is independent of simulation and meter continuity. */
export function getPartTraceConnections(board: NormalizedBoard): PartConnections {
  const policy = getPartDefinition(board)?.trace;
  if (typeof policy === "function") return [...getPartBonds(board), ...policy(board)];
  if (policy === "pair") return [...getPartBonds(board), ...(board.pins.length === 2 ? [[board.pins[0]!.id, board.pins[1]!.id] as const] : [])];
  if (policy !== "role-bus") return getPartBonds(board);
  const byRole = new Map<string, string>();
  const pairs: Array<readonly [string, string]> = [...getPartBonds(board)];
  for (const pin of board.pins) {
    const first = byRole.get(pin.role);
    if (first) pairs.push([first, pin.id]);
    else byRole.set(pin.role, pin.id);
  }
  return pairs;
}

export function traceElectricalNet(diagram: NormalizedDiagram, startPinRef: string, options: { throughPassives?: boolean } = {}): NetTraceResult {
  const throughPassives = options.throughPassives ?? true;
  const pinRefs = new Set<string>(), wireIds = new Set<string>(), boardIds = new Set<string>();
  const result = { startPinRef, wireIds, pinRefs, boardIds, throughPassives };
  if (!diagram.pinMap.has(startPinRef)) return result;
  const adjacency = new Map<string, Array<{ ref: string; wireId?: string }>>();
  const connect = (a: string, b: string, wireId?: string) => {
    if (!diagram.pinMap.has(a) || !diagram.pinMap.has(b)) throw new Error(`Trace references missing terminals: ${a}, ${b}`);
    adjacency.set(a, [...(adjacency.get(a) ?? []), {ref:b, wireId}]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), {ref:a, wireId}]);
  };
  for (const wire of diagram.wires) connect(wire.fromRef, wire.toRef, wire.id);
  for (const board of diagram.boards) {
    const pairs = !throughPassives && getPartDefinition(board)?.trace !== "role-bus" ? getPartBonds(board) : getPartTraceConnections(board);
    for (const [a,b] of pairs) connect(`${board.id}.${a}`, `${board.id}.${b}`);
  }
  const queue = [startPinRef];
  pinRefs.add(startPinRef);
  for (let index = 0; index < queue.length; index++) {
    const ref = queue[index]!;
    boardIds.add(diagram.pinMap.get(ref)!.boardId);
    for (const edge of adjacency.get(ref) ?? []) {
      if (edge.wireId) wireIds.add(edge.wireId);
      if (!pinRefs.has(edge.ref)) { pinRefs.add(edge.ref); queue.push(edge.ref); }
    }
  }
  return result;
}
