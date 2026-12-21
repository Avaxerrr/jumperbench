import { getBoardConnections, resolveWireColor, type ComputedDiagram, type NormalizedBoard, type ThemeMode } from "@jumperbench/core";

interface Props {
  computed: ComputedDiagram;
  board: NormalizedBoard;
  wiredKeys: Set<string>;
  selectedWireId: string | null;
  colorOverrides: Record<string, string>;
  theme: ThemeMode;
  onTraceConnection?: (ref: string) => void;
  onSelectWire: (id: string) => void;
}
export function BoardConnections({ computed, board, wiredKeys, selectedWireId, colorOverrides, theme, onSelectWire, onTraceConnection }: Props) {
  const wires = getBoardConnections(computed, new Set([board.id]));
  const byPin = new Map<string, typeof wires>();
  for (const routed of wires) {
    const { fromBoardId, fromRef, toRef } = routed.wire;
    const ref = fromBoardId === board.id ? fromRef : toRef;
    if (!byPin.has(ref)) byPin.set(ref, []);
    byPin.get(ref)!.push(routed);
  }
  return <section class="jb-board-connections" aria-label={`Connections for ${board.name}`}>
    <strong>Connections ({wires.length})</strong>
    {!wires.length && <p>No wires connected.</p>}
    <div class="jb-board-connections-list">
      {[...byPin].map(([ref, attached]) => <details open key={ref}>
        <summary>
          {computed.diagram.pinMap.get(ref)?.label ?? ref} ({attached.length})
          {onTraceConnection && <button type="button" class="jb-btn jb-btn-sm" title={"Trace " + ref}
            onClick={e => { e.preventDefault(); onTraceConnection(ref); }}>Trace net</button>}
        </summary>
        {attached.map(routed => {
          const wire = routed.wire;
          const localRef = wire.fromBoardId === board.id ? wire.fromRef : wire.toRef;
          const otherRef = localRef === wire.fromRef ? wire.toRef : wire.fromRef;
          const otherId = localRef === wire.fromRef ? wire.toBoardId : wire.fromBoardId;
          const local = computed.diagram.pinMap.get(localRef), other = computed.diagram.pinMap.get(otherRef);
          const destination = computed.diagram.boardMap.get(otherId)?.name ?? otherId;
          const index = computed.wires.indexOf(routed);
          const color = resolveWireColor(colorOverrides[wire.stableKey] ?? wire.color,
            [wire.inferredPresetId ?? "", wire.fromPinId, wire.toPinId], theme, index);
          const done = wiredKeys.has(wire.stableKey);
          return <button type="button" key={wire.id} data-connection-wire-id={wire.id}
            aria-pressed={selectedWireId === wire.id} class={`jb-connection-row ${selectedWireId === wire.id ? "jb-btn-active-soft" : ""}`}
            onClick={() => onSelectWire(wire.id)}>
            <span class="jb-dot" style={{ background: color.stroke, borderColor: color.casing }} />
            <span>{local?.label ?? localRef} → {destination}.{other?.label ?? otherRef}</span>
            <small>{done ? "Wired" : "To wire"}</small>
          </button>;
        })}
      </details>)}
    </div>
  </section>;
}
