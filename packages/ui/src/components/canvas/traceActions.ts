import type { NetTraceResult, NormalizedBoard, NormalizedDiagram, NormalizedWire } from "@jumperbench/core";
import { endpointLabel, traceConnections, traceWires, type TraceScope } from "../../state/connectionTrace.js";
import { IconPin, IconZap } from "../Icons.js";
import type { CanvasMenuAction } from "./CanvasContextMenu.js";

export type StartTrace = (ref: string | null, scope?: TraceScope, wire?: string | null) => void;

export function traceActions(diagram: NormalizedDiagram, start: StartTrace, preview: (trace: NetTraceResult) => void) {
  const individual = (wire: NormalizedWire, ref: string, label: string): CanvasMenuAction => ({
    id: "trace-wire-" + wire.id, label, icon: IconPin,
    preview: () => preview(traceWires(ref, [wire])),
    run: () => start(ref, "net", wire.id),
  });
  const net = (ref: string): CanvasMenuAction => {
    const trace = traceConnections(diagram, ref, "net");
    return { id: "trace-net", label: "Trace entire net", shortcut: "trace", icon: IconZap, count: trace.wireIds.size,
      preview: () => preview(trace), run: () => start(ref, "net") };
  };
  return {
    pin(ref: string): CanvasMenuAction[] {
      const direct = traceConnections(diagram, ref, "direct");
      const children = diagram.wires.filter(w => direct.wireIds.has(w.id)).map(w => {
        const other = w.fromRef === ref ? w.toRef : w.fromRef;
        return individual(w, ref, w.id + " · " + endpointLabel(diagram, other));
      });
      return [net(ref), { id: "trace-direct", label: "Direct connections", icon: IconPin, count: children.length,
        preview: () => preview(direct), run: () => start(ref, "direct") },
        { id: "trace-individual", label: "Show individual wire", icon: IconPin, disabled: !children.length, children }];
    },
    board(board: NormalizedBoard, showAll: () => void): CanvasMenuAction[] {
      const wires = diagram.wires.filter(w => w.fromBoardId === board.id || w.toBoardId === board.id);
      const pins = board.pins.flatMap(pin => {
        const count = wires.filter(w => w.fromRef === pin.ref || w.toRef === pin.ref).length;
        return count ? [{ id: "trace-" + pin.ref, label: pin.label, count, icon: IconPin,
          preview: () => preview(traceConnections(diagram, pin.ref, "net")), run: () => start(pin.ref, "net") }] : [];
      });
      return [
        { id: "connections", label: "Show all connections", icon: IconPin, count: wires.length, disabled: !wires.length,
          preview: () => { if (wires.length) preview(traceWires(wires[0]!.fromRef, wires)); }, run: showAll },
        { id: "trace-by-pin", label: "Trace by pin", icon: IconZap, disabled: !pins.length, children: pins },
      ];
    },
    wire(wire: NormalizedWire, showBoards: () => void): CanvasMenuAction[] {
      return [net(wire.fromRef), individual(wire, wire.fromRef, "Highlight endpoints"),
        { id: "connected-boards", label: "Show connected components", icon: IconPin,
          preview: () => preview(traceWires(wire.fromRef, [wire])), run: showBoards }];
    },
  };
}
