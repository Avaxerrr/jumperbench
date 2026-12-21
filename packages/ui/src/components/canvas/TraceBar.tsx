import { useState } from "preact/hooks";
import type { NetTraceResult, NormalizedDiagram } from "@jumperbench/core";
import { endpointLabel, traceWires, type TraceScope } from "../../state/connectionTrace.js";
import { IconX, IconZap } from "../Icons.js";
import type { StartTrace } from "./traceActions.js";

interface Props {
  diagram: NormalizedDiagram;
  trace: NetTraceResult | null;
  scope: TraceScope;
  wireId: string | null;
  isolate: boolean;
  onIsolate: () => void;
  onFit: () => void;
  onTrace: StartTrace;
  onExit: () => void;
  onPreview: (trace: NetTraceResult | null) => void;
}

export function TraceBar({ diagram, trace, scope, wireId, isolate, onIsolate, onFit, onTrace, onExit, onPreview }: Props) {
  const [expanded, setExpanded] = useState(false);
  const wires = diagram.wires.filter(w => trace?.wireIds.has(w.id));
  const ref = trace?.startPinRef;
  return <div class="jb-trace-bar" onClick={e => e.stopPropagation()} onKeyDown={e => {
    if (e.key === "Escape") { e.preventDefault(); onPreview(null); onExit(); }
  }}>
    <IconZap size={14} style={{ color: "#f59e0b" }} />
    {ref ? <>
      <span class="jb-trace-title" title={ref}>Traced {ref}</span>
      <select aria-label="Trace scope" value={scope} onChange={e => onTrace(ref, e.currentTarget.value as TraceScope)}>
        <option value="direct">Direct</option>
        <option value="net">Entire net</option>
        <option value="extended">Through series parts</option>
      </select>
      <button type="button" class="jb-btn jb-btn-sm" aria-expanded={expanded}
        onClick={() => { onPreview(null); setExpanded(!expanded); }}>{wireId ?? (wires.length + (wires.length === 1 ? " wire" : " wires"))} ▾</button>
      <button type="button" class="jb-btn jb-btn-sm" aria-pressed={isolate} onClick={onIsolate}>Isolate</button>
      <button type="button" class="jb-btn jb-btn-sm" onClick={onFit}>Fit</button>
      <button type="button" class="jb-btn jb-btn-sm" onClick={() => { setExpanded(false); onTrace(null); }}>Clear</button>
      {expanded && <div class="jb-trace-results" onMouseLeave={() => onPreview(null)}>
        <button type="button" onMouseEnter={() => onPreview(null)} aria-pressed={!wireId} onClick={() => onTrace(ref, scope)}>Show all ({wires.length})</button>
        {wires.map(w => {
          const preview = () => onPreview(traceWires(ref, [w]));
          return <button type="button" key={w.id} title={`${w.fromRef} → ${w.toRef}`} aria-pressed={wireId === w.id} onMouseEnter={preview} onFocus={preview}
            onBlur={() => onPreview(null)} onClick={() => { onPreview(null); onTrace(ref, scope, w.id); }}>
            <strong>{w.id}</strong> {endpointLabel(diagram, w.fromRef)} → {endpointLabel(diagram, w.toRef)}
          </button>;
        })}
      </div>}
    </> : <span>Trace Net · Click a pin or wire to show connections</span>}
    <button type="button" class="jb-btn jb-btn-ghost jb-btn-icon-sm" onClick={onExit}
      title="Exit Trace Net tool" aria-label="Exit Trace Net tool"><IconX size={13} /></button>
  </div>;
}
