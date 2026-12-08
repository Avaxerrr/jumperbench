import type { ComputedDiagram, NormalizedBoard, RoutedWire } from "@jumperbench/core";
import { getPartDefinition, isPartController, isPartPowerOutput } from "@jumperbench/core";

export interface BuildWireGroup {
  board: NormalizedBoard;
  members: NormalizedBoard[];
  wires: RoutedWire[];
  connections: RoutedWire[];
}

/** Group connected small branches with their attached board. Start each task at
 * the first authored connection still unassigned, finish its more local endpoint,
 * then continue. No controller/source category is globally moved to the end.
 * Task wires occur once; completion also counts connections handled earlier.
 */
export function groupBuildWires(computed: ComputedDiagram): BuildWireGroup[] {
  const boards = computed.diagram.boards;
  const rank = new Map(boards.map((board, index) => [board.id, index]));
  const incident = new Map(boards.map(board => [board.id, new Set<RoutedWire>()]));
  const adjacent = new Map(boards.map(board => [board.id, new Set<string>()]));
  for (const routed of computed.wires) {
    const { fromBoardId: a, toBoardId: b } = routed.wire;
    incident.get(a)!.add(routed); incident.get(b)!.add(routed);
    adjacent.get(a)!.add(b); adjacent.get(b)!.add(a);
  }
  const small = new Set(boards.filter(board => {
    const definition = getPartDefinition(board);
    return definition?.frameless && board.pins.length <= 3 && !definition.power?.sources
      && !isPartController(board) && !board.pins.some(pin => isPartPowerOutput(board, pin.id));
  }).map(board => board.id));
  const owner = new Map(boards.filter(board => !small.has(board.id)).map(board => [board.id, board.id]));
  const visited = new Set<string>();
  for (const board of boards) {
    if (!small.has(board.id) || visited.has(board.id)) continue;
    const branch = [board.id], boundary = new Set<string>(); visited.add(board.id);
    for (let i = 0; i < branch.length; i++) for (const neighbor of adjacent.get(branch[i]!)!) {
      if (!small.has(neighbor)) boundary.add(neighbor);
      else if (!visited.has(neighbor)) { visited.add(neighbor); branch.push(neighbor); }
    }
    const anchor = [...boundary].sort((a, b) => incident.get(a)!.size - incident.get(b)!.size || rank.get(a)! - rank.get(b)!)[0] ?? board.id;
    for (const id of branch) owner.set(id, anchor);
  }
  const byOwner = new Map<string, BuildWireGroup>();
  for (const board of boards) {
    const id = owner.get(board.id)!;
    if (!byOwner.has(id)) byOwner.set(id, { board: computed.diagram.boardMap.get(id)!, members: [], wires: [], connections: [] });
  }
  for (const group of byOwner.values()) {
    group.members = [group.board, ...boards.filter(board => board.id !== group.board.id && owner.get(board.id) === group.board.id)];
  }
  for (const wire of computed.wires) {
    const a = byOwner.get(owner.get(wire.wire.fromBoardId)!)!, b = byOwner.get(owner.get(wire.wire.toBoardId)!)!;
    a.connections.push(wire); if (a !== b) b.connections.push(wire);
  }
  const assigned = new Set<string>();
  const groups: BuildWireGroup[] = [];
  for (const wire of computed.wires) {
    if (assigned.has(wire.wire.id)) continue;
    const a = byOwner.get(owner.get(wire.wire.fromBoardId)!)!, b = byOwner.get(owner.get(wire.wire.toBoardId)!)!;
    const group = a.connections.length < b.connections.length || a.connections.length === b.connections.length && rank.get(a.board.id)! <= rank.get(b.board.id)! ? a : b;
    group.wires = group.connections.filter(routed => !assigned.has(routed.wire.id));
    for (const routed of group.wires) assigned.add(routed.wire.id);
    groups.push(group);
  }
  return groups;
}

export function getBuildGroupProgress(group: BuildWireGroup, wiredKeys: ReadonlySet<string>) {
  const completed = group.connections.filter(wire => wiredKeys.has(wire.wire.stableKey)).length;
  return { completed, total: group.connections.length, complete: completed === group.connections.length };
}
