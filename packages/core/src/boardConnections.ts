import type { ComputedDiagram, RoutedWire } from "./router.js";

export type ConnectionScope = "all" | "external";

/** Direct incident wires only. Each physical wire appears once, including same-board wires. */
export function getBoardConnections(
  computed: Pick<ComputedDiagram, "wires">,
  boardIds: ReadonlySet<string>,
  scope: ConnectionScope = "all",
): RoutedWire[] {
  const seen = new Set<string>();
  return computed.wires.filter(({ wire }) => {
    const from = boardIds.has(wire.fromBoardId);
    const to = boardIds.has(wire.toBoardId);
    const included = scope === "external" ? from !== to : from || to;
    if (!included || seen.has(wire.id)) return false;
    seen.add(wire.id);
    return true;
  });
}
