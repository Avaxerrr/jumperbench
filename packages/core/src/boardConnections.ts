import type { ComputedDiagram, RoutedWire } from "./router.js";

/** Direct incident wires only. Each physical wire appears once, including same-board wires. */
export function getBoardConnections(computed: Pick<ComputedDiagram, "wires">, boardIds: ReadonlySet<string>): RoutedWire[] {
  return computed.wires.filter(({ wire }) => boardIds.has(wire.fromBoardId) || boardIds.has(wire.toBoardId));
}
