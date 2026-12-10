import { useState } from "preact/hooks";
import type { PowerBudgetReport, PowerProfile, SimulationInputState, SimulationResult, WiringSpecInput } from "@jumperbench/core";
import { IconZap } from "./Icons.js";
import { displayRating, formatPowerRange, formatPowerWatts } from "./powerPresentation.js";
import { APP_VERSION, UI_BUILD } from "../version.js";

type Accounting = NonNullable<PowerBudgetReport["accounting"]>;
interface Props { accounting: Accounting; simulation: SimulationResult | null; simPowered: boolean; onFocusBoard?: (id: string) => void;
  profileSnapshots?: Array<{ boardId: string; profile?: PowerProfile | null }>;
  analysisContext?: () => { circuit: WiringSpecInput; input: SimulationInputState } }

export function createPowerAnalysisReport(accounting: Accounting, simulation: SimulationResult | null, profiles: Props["profileSnapshots"] = [], context?: ReturnType<NonNullable<Props["analysisContext"]>>) {
  return { version: 1, kind: "jumperbench-power-analysis", generatedAt: new Date().toISOString(),
    appVersion: APP_VERSION, appBuild: UI_BUILD,
    interpretation: "Software steady-state DC and nominal planning report; not a physical measurement or hardware certification.",
    accounting, profiles, circuit: context?.circuit, simulationInput: context?.input,
    operatingPoint: simulation ? { powered: simulation.powered, converged: simulation.converged, profileValidity: simulation.profileValidity, powerValidity: simulation.powerValidity,
      shortCircuit: simulation.shortCircuit, totalInputPowerMw: simulation.totalInputPowerMw, sourcePower: simulation.sourcePower,
      runtimeStates:simulation.runtimeStates, signalDomains:simulation.signalDomains, pinVoltages: simulation.pinVoltages, wireStates: simulation.wireStates, boardStates: simulation.boardStates, psuChannels: simulation.psuChannels, alerts: simulation.alerts } : null,
    assumptions: ["Planning uses declared operating modes and nominal source voltages.", "Unknown data is excluded and remains incomplete.",
      "Primary source input power is counted once; converter outputs are already represented upstream.",
      "Efficiency excludes any separately configured quiescent-current term.", "This static point does not run saved behavior programs; use a timed scenario for execution. Switching transients are not solved."] };
}

/** Source-port accounting preserves watts across voltage domains and counts primary inputs once. */
export function AccountingPowerBudgetCard({ accounting, simulation, simPowered, onFocusBoard, profileSnapshots, analysisContext }: Props) {
  const [allRails, setAllRails] = useState(false), [allSources, setAllSources] = useState(false);
  const [analysis, setAnalysis] = useState<ReturnType<NonNullable<Props["analysisContext"]>> | null>(null);
  const [AnalysisDialog, setAnalysisDialog] = useState<typeof import("./PowerAnalysisDialog.js")["PowerAnalysisDialog"] | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false), [analysisError, setAnalysisError] = useState("");
  const openAnalysis = async () => {
    if (!analysisContext) return;
    setAnalysisLoading(true); setAnalysisError("");
    try { const snapshot = structuredClone(analysisContext()); const Dialog = AnalysisDialog ?? (await import("./PowerAnalysisDialog.js")).PowerAnalysisDialog; setAnalysisDialog(() => Dialog); setAnalysis(snapshot); }
    catch (failure) { setAnalysisError(failure instanceof Error ? failure.message : "Unable to open power analysis."); }
    finally { setAnalysisLoading(false); }
  };
  const primary = accounting.sources.filter(source => source.primary);
  const chips = allSources ? primary : primary.slice(0, 2);
  const liveSourceFor=(source:Accounting["sources"][number])=>simPowered&&source.primary?simulation?.sourcePower?.find(item=>item.boardId===source.boardId&&item.pinRef===`${source.boardId}.${source.pinId}`):undefined;
  const overloaded = accounting.sources.filter(source => source.limitMa !== undefined && (source.peakMa > source.limitMa || (liveSourceFor(source)?.currentMa??0)>source.limitMa));
  const remaining = accounting.sources.filter(source => !overloaded.includes(source));
  const rails = allRails ? [...overloaded, ...remaining] : [...overloaded, ...remaining.slice(0, Math.max(0, 3 - overloaded.length))];
  const hiddenRails = accounting.sources.length - rails.length;
  const loadById = new Map(accounting.loads.map(load => [load.id, load]));
  const unknownCount = new Set(accounting.unknownLoads.map(load => load.boardId)).size;
  const disconnected = accounting.loads.filter(load => load.status === "disconnected");
  const notConverged = simulation?.converged === false;
  const outsideModel = simulation?.powerValidity?.valid === false || simulation?.profileValidity?.valid === false;
  const live = !simPowered || !simulation ? "Power OFF" : simulation.shortCircuit ? "SHORT!" : notConverged ? "DC not converged" : outsideModel ? "DC outside model" : simulation.totalInputPowerMw === undefined ? "DC result unavailable" : `${formatPowerWatts(simulation.totalInputPowerMw)} DC ${simulation.powerValidity?.estimated ? "estimated" : "modeled"}`;
  const hasPlan = accounting.complete || accounting.typicalInputMw > 0 || accounting.peakInputMw > 0;
  const exportReport = () => {
    const blob = new Blob([JSON.stringify(createPowerAnalysisReport(accounting, simulation, profileSnapshots, analysisContext?.()), null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob), anchor = document.createElement("a"); anchor.href = url; anchor.download = "jumperbench-power-analysis.json"; anchor.click(); URL.revokeObjectURL(url);
  };

  return <div class="jb-insp-card jb-power-card jb-power-accounting">
    <div class="jb-insp-card-head"><span class="jb-popover-section-title" style={{ marginBottom: 0 }}>Power Summary</span>
      <strong class={`jb-power-live${simulation?.shortCircuit ? " jb-text-danger" : notConverged || outsideModel ? " jb-insp-warning-text" : ""}`}
        title="Steady-state DC model output at primary supply terminals. This is not a physical measurement; planning coverage is shown separately.">{live}</strong>
    </div>
    {simPowered && simulation && (notConverged || outsideModel) && <details class="jb-power-details jb-power-checks"><summary>DC result is provisional</summary><div class="jb-power-detail-body">
      <p class="jb-insp-muted-note">The operating point is outside an implemented profile's valid conditions or did not converge. A zero result here does not predict zero hardware consumption.</p>
      {(simulation.powerValidity?.issues ?? simulation.profileValidity?.issues)?.map((issue, index) => <p key={index} class="jb-insp-muted-note">{issue.message}</p>)}
    </div></details>}
    {simPowered && simulation?.powerValidity?.estimated && !outsideModel && !notConverged && <details class="jb-power-details jb-power-checks"><summary>DC model uses estimates</summary><div class="jb-power-detail-body">
      <p class="jb-insp-muted-note">Source power is calculated through the modeled circuit. Legacy board-current ratings or ideal internal conversion paths remain assumptions; this is not measured hardware demand.</p>
      {simulation.powerValidity.issues.map((issue, index) => <p class="jb-insp-muted-note" key={index}>{issue.message}</p>)}
    </div></details>}
    <div class="jb-power-estimate" title="Typical–peak planning input power. Converter input demand includes declared losses; downstream output power is not added a second time.">
      {hasPlan ? `${accounting.complete ? "Input plan" : "Known input plan"}: ${formatPowerRange(accounting.typicalInputMw, accounting.peakInputMw)}` : "Input plan unavailable"}
      {!accounting.complete && <span class="jb-power-coverage"> · incomplete</span>}
    </div>
    <div class={`jb-insp-sources jb-power-sources${allSources ? " jb-power-scroll" : ""}`}>
      {chips.length ? chips.map(source => <button key={source.id} type="button" class="jb-insp-source-chip" onClick={() => onFocusBoard?.(source.boardId)}
        title={`Input source: ${source.boardName}.${source.pinId} relative to ${source.returnPinId}; ${source.voltageV}V${source.limitMa === undefined ? "; current limit unspecified" : `; ${source.limitMa}mA ${source.basis} limit`}. Locate source.`}>
        <IconZap size={10} /><span class="jb-insp-source-name">{source.boardName}</span><span class="jb-insp-source-meta">{source.voltageV}V</span>
      </button>) : <span class="jb-insp-muted-note">No active primary input source.</span>}
    </div>
    {primary.length > 2 && <button type="button" class="jb-power-more" aria-expanded={allSources} onClick={() => setAllSources(value => !value)}>
      {allSources ? "Show fewer sources" : `Show ${primary.length - 2} more sources`}</button>}

    {unknownCount > 0 && <details class="jb-power-details jb-power-unknown"><summary>{unknownCount} {unknownCount === 1 ? "part has" : "parts have"} incomplete power data</summary>
      <div class="jb-power-detail-body"><p class="jb-insp-muted-note">Unknown consumption is excluded, not treated as zero. Known modeled subtotals do not establish complete hardware demand.</p>
        <div class="jb-power-scroll jb-power-loads">{accounting.unknownLoads.map((load, index) => <div key={`${load.boardId}:${index}`} class="jb-power-data-item">
          <button type="button" class="jb-power-load" title={`Locate ${load.boardName}`} onClick={() => onFocusBoard?.(load.boardId)}><span>{load.boardName}</span></button>
          <p class="jb-insp-muted-note">{load.reason}</p>
        </div>)}</div>
      </div>
    </details>}

    {accounting.issues.length > 0 && <details class="jb-power-details jb-power-checks"><summary>Review {accounting.issues.length} power {accounting.issues.length === 1 ? "check" : "checks"}</summary>
      <div class="jb-power-detail-body jb-power-scroll">{accounting.issues.map((issue, index) => <div class="jb-power-data-item" key={`${issue.code}:${index}`}>
        {issue.boardId ? <button type="button" class="jb-power-load" onClick={() => onFocusBoard?.(issue.boardId!)}><span>{issue.message}</span></button> : <p class="jb-insp-muted-note">{issue.message}</p>}
      </div>)}</div>
    </details>}

    {rails.length > 0 && <div class="jb-power-rails">{rails.map(source => {
      const liveSource=liveSourceFor(source);
      const over = overloaded.includes(source);
      const danger = source.limitMa !== undefined && (source.typicalMa > source.limitMa || (liveSource?.currentMa??0)>source.limitMa) && source.basis !== "estimate";
      const color = danger ? "var(--jb-danger-text)" : over ? "var(--jb-warn-text)" : "var(--jb-text-subtle)";
      const fullName = `${source.boardName} · ${source.pinId}`;
      const loads = source.loadIds.map(id => loadById.get(id)).filter(load => load !== undefined);
      const role = source.primary ? "Primary input" : source.kind === "converter" ? "Converter output" : "Legacy rail";
      const usage = liveSource ? `${formatPowerWatts(liveSource.powerMw)} DC` : `${formatPowerRange(source.typicalMw, source.peakMw)} plan`;
      const barCurrent=liveSource?.currentMa??source.peakMa;
      return <details key={source.id} class="jb-power-details jb-power-rail">
        <summary aria-label={`${fullName}: ${usage}${!source.complete ? ", incomplete" : ""}${over ? source.basis === "estimate" ? ", above estimate" : ", above limit" : ""}`}>
          <span class="jb-power-rail-heading"><span class="jb-power-rail-name" title={fullName}>{fullName}</span>
            {over ? <span class="jb-power-flag" style={{ color }}>{source.basis === "estimate" ? "Above estimate" : danger ? "Over limit" : "Peak over limit"}</span> : !source.complete ? <span class="jb-power-flag">Incomplete</span> : <span class="jb-power-flag">{source.primary ? "Input" : "Output"}</span>}
          </span>
          <span class="jb-power-rail-reading"><span class="jb-power-bar" aria-hidden="true"><span style={{ background: color, width: `${source.limitMa === undefined ? 0 : Math.max(0, Math.min(100, barCurrent / Math.max(source.limitMa, .000001) * 100))}%` }} /></span>
            <span class="jb-power-usage" style={{ color }}>{usage}</span></span>
        </summary>
        <div class="jb-power-detail-body">
          <button type="button" class="jb-power-load" onClick={() => onFocusBoard?.(source.boardId)}><span>{fullName}</span></button>
          {liveSource && <p class="jb-insp-muted-note">DC operating point: {liveSource.voltageV.toFixed(3)} V · {liveSource.currentMa.toFixed(3)} mA. {outsideModel||notConverged ? "Provisional result; review model diagnostics." : "Software model, not a physical measurement."}</p>}
          <p class="jb-insp-muted-note">{role} plan: {source.voltageV} V relative to {source.returnPinId}. {displayRating(source.typicalMa)}–{displayRating(source.peakMa)} mA typical–peak.
            {source.limitMa === undefined ? " Current limit unspecified." : ` Limit: ${source.limitMa} mA (${source.basis}).`}{!source.complete ? " Known loads only; this rail is incomplete." : ""}</p>
          {source.evidence && <p class="jb-insp-muted-note">{source.evidence.basis} data{source.evidence.source ? ` · ${source.evidence.source}` : ""}{source.evidence.conditions ? ` · ${source.evidence.conditions}` : ""}</p>}
          <div class="jb-power-scroll jb-power-loads">{loads.map(load => <div class="jb-power-data-item" key={load.id}>
            <button type="button" class="jb-power-load" onClick={() => onFocusBoard?.(load.boardId)}><span>{load.boardName}</span>
              <span class="jb-power-load-current">{load.typicalMw === undefined || load.peakMw === undefined ? load.status : formatPowerRange(load.typicalMw, load.peakMw)}</span></button>
            <p class="jb-insp-muted-note">{load.pinId} → {load.returnPinId} · {load.basis}{load.modeId ? ` · mode ${load.modeId}` : ""}{load.modelType ? ` · ${load.modelType}` : ""}
              {load.evidence?.source ? ` · ${load.evidence.source}` : ""}{load.evidence?.conditions ? ` · ${load.evidence.conditions}` : ""}</p>
          </div>)}</div>
        </div>
      </details>;
    })}
      {(hiddenRails > 0 || allRails && accounting.sources.length > Math.max(3, overloaded.length)) && <button type="button" class="jb-power-more" aria-expanded={allRails} onClick={() => setAllRails(value => !value)}>
        {allRails ? "Show fewer rails" : `Show ${hiddenRails} more ${hiddenRails === 1 ? "rail" : "rails"}`}</button>}
    </div>}

    <details class="jb-power-details jb-power-scope"><summary>Calculation scope{disconnected.length ? ` · ${disconnected.length} disconnected ${disconnected.length === 1 ? "load" : "loads"}` : ""}</summary>
      <div class="jb-power-detail-body"><p class="jb-insp-muted-note">DC modeled shows the steady-state source-terminal result for implemented electrical models. The planning range uses declared operating data; its coverage can differ from DC coverage.</p>
        <p class="jb-insp-muted-note">The input plan counts primary inputs once. Converter outputs are listed for rail checks and are already represented upstream. Do not add the rail rows together.</p>
        <p class="jb-insp-muted-note">Profiles may be configured, estimated, documented or measured under stated conditions. These results do not establish firmware behavior, transient performance or measured hardware consumption.</p>
        {disconnected.length > 0 && <div class="jb-power-scroll">{disconnected.map(load => <button type="button" key={load.id} class="jb-power-load" onClick={() => onFocusBoard?.(load.boardId)}><span>{load.boardName} · {load.pinId}</span><span class="jb-power-load-current">Disconnected</span></button>)}</div>}
        <button type="button" class="jb-btn jb-btn-sm" onClick={exportReport}>Export power report</button>
        {analysisContext && <button type="button" class="jb-btn jb-btn-sm" disabled={analysisLoading} onClick={() => void openAnalysis()}>{analysisLoading ? "Opening analysis…" : "Run scenarios & compare measurements"}</button>}
        {analysisError && <p class="jb-power-profile-error" role="alert">{analysisError}</p>}
      </div>
    </details>
    {analysis && AnalysisDialog && <AnalysisDialog context={analysis} onClose={() => setAnalysis(null)} />}
  </div>;
}
