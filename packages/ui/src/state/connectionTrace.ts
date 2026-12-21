import { traceElectricalNet, type NetTraceResult, type NormalizedDiagram, type NormalizedWire } from "@jumperbench/core";

export type TraceScope = "direct" | "net" | "extended";

export function endpointLabel(diagram: NormalizedDiagram, ref: string): string {
  const pin = diagram.pinMap.get(ref);
  if (!pin) return ref;
  return (diagram.boardMap.get(pin.boardId)?.name ?? pin.boardId) + "." + pin.label;
}

export function traceWires(startPinRef: string, wires: NormalizedWire[]): NetTraceResult {
  return {
    startPinRef,
    wireIds: new Set(wires.map(wire => wire.id)),
    pinRefs: new Set([startPinRef, ...wires.flatMap(wire => [wire.fromRef, wire.toRef])]),
    boardIds: new Set([startPinRef.split(".")[0]!, ...wires.flatMap(wire => [wire.fromBoardId, wire.toBoardId])]),
    throughPassives: false,
  };
}

export function traceConnections(diagram: NormalizedDiagram, ref: string, scope: TraceScope) {
  if (scope === "direct") return traceWires(ref, diagram.wires.filter(w => w.fromRef === ref || w.toRef === ref));
  return traceElectricalNet(diagram, ref, { throughPassives: scope === "extended" });
}
