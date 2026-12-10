import { useState } from "preact/hooks";
import type { PowerBudgetReport, PowerProfile, SimulationInputState, SimulationResult, WiringSpecInput } from "@jumperbench/core";
import { IconZap } from "./Icons.js";
import { AccountingPowerBudgetCard } from "./AccountingPowerBudgetCard.js";

interface Props {
  budget: PowerBudgetReport;
  simPowered: boolean;
  simulation: SimulationResult | null;
  onFocusBoard?: (boardId: string) => void;
  profileSnapshots?: Array<{ boardId: string; profile?: PowerProfile | null }>;
  analysisContext?: () => { circuit: WiringSpecInput; input: SimulationInputState };
}

export function DynamicPowerBudgetCard(props: Props) {
  return props.budget.accounting ? <AccountingPowerBudgetCard accounting={props.budget.accounting} simPowered={props.simPowered}
    simulation={props.simulation} onFocusBoard={props.onFocusBoard} profileSnapshots={props.profileSnapshots} analysisContext={props.analysisContext} /> : <LegacyPowerBudgetCard {...props} />;
}

/** Compatibility for older report producers; current reports use source-port watts. */
function LegacyPowerBudgetCard({ budget, simPowered, simulation, onFocusBoard }: Props) {
  const [showAllRails, setShowAllRails] = useState(false);
  const [showAllSources, setShowAllSources] = useState(false);
  const unknownLoads = budget.unknownLoads ?? [];
  const estLabel = budget.totalTypicalMa > 0 || budget.totalPeakMa > 0
    ? `Est. ${budget.totalTypicalMa}${budget.totalTypicalMa === budget.totalPeakMa ? "" : `–${budget.totalPeakMa}`} mA${unknownLoads.length ? " + unknown" : ""}`
    : unknownLoads.length ? "Current unspecified" : null;
  // Keep every overload visible, even when the remaining rail list is collapsed.
  const overloaded = budget.rails.filter(rail => rail.overloadedTypical || rail.overloadedPeak);
  const remaining = budget.rails.filter(rail => !rail.overloadedTypical && !rail.overloadedPeak);
  const rails = showAllRails ? [...overloaded, ...remaining] : [...overloaded, ...remaining.slice(0, Math.max(0, 3 - overloaded.length))];
  const hiddenRails = budget.rails.length - rails.length;
  const sources = showAllSources ? budget.activeSources : budget.activeSources.slice(0, 2);

  return (
    <div class="jb-insp-card jb-power-card">
      <div class="jb-insp-card-head">
        <span class="jb-popover-section-title" style={{ marginBottom: 0 }}>Power Summary</span>
        <strong class={`jb-power-live ${simulation?.shortCircuit ? "jb-text-danger" : simPowered ? "jb-text-success" : ""}`}>
          {simPowered && simulation ? simulation.shortCircuit ? "SHORT!" : `${simulation.totalCurrentMa.toFixed(1)} mA simulated` : "Power OFF"}
        </strong>
      </div>
      {estLabel && <div class="jb-power-estimate"
        title={`Typical–peak planning draw from declared component data${budget.hasEstimatedDraw ? " and model estimates" : ""}. Unspecified part current is excluded.`}>
        {estLabel}
      </div>}
      <div class={`jb-insp-sources jb-power-sources${showAllSources ? " jb-power-scroll" : ""}`}>
        {sources.length ? sources.map(src => (
          <button key={JSON.stringify([src.boardId, src.sourcePinId ?? src.kind])} type="button"
            class="jb-insp-source-chip" onClick={() => onFocusBoard?.(src.boardId)}
            title={`Power source: ${src.name} (${src.voltageLabel}, ${src.maxMa === undefined ? "current limit unspecified" : `${src.maxMa} mA ${src.limitBasis === "estimate" ? "model estimate; verify hardware limits" : src.limitBasis === "configured" ? "configured limit" : "documented limit"}`}). Click to locate.`}>
            <IconZap size={10} style={{ color: "var(--jb-success)" }} />
            <span class="jb-insp-source-name">{src.name}</span>
            <span class="jb-insp-source-meta">{src.voltageLabel}{src.limitBasis === "estimate" ? " · est." : ""}</span>
          </button>
        )) : <span class="jb-insp-muted-note">No active supply — enable an output or add a bench PSU or battery.</span>}
      </div>
      {budget.activeSources.length > 2 && <button type="button" class="jb-power-more" aria-expanded={showAllSources}
        onClick={() => setShowAllSources(value => !value)}>{showAllSources ? "Show fewer sources" : `Show ${budget.activeSources.length - 2} more sources`}</button>}

      {unknownLoads.length > 0 && <details class="jb-power-details jb-power-unknown">
        <summary>{unknownLoads.length} {unknownLoads.length === 1 ? "part has" : "parts have"} unspecified current</summary>
        <div class="jb-power-detail-body">
          <p class="jb-insp-muted-note">Excluded from estimates. Actual demand may be higher.</p>
          <div class="jb-power-scroll jb-power-loads">
            {unknownLoads.map(load => <button key={load.boardId} type="button" class="jb-power-load"
              onClick={() => onFocusBoard?.(load.boardId)} title={`Locate ${load.boardName}`}>
              <span>{load.boardName}</span>
            </button>)}
          </div>
        </div>
      </details>}

      {rails.length > 0 && <div class="jb-power-rails">
        {rails.map(rail => {
          const unknown = rail.unknownLoads ?? [];
          const estimated = rail.limitBasis === "estimate";
          const over = rail.overloadedTypical || rail.overloadedPeak;
          const danger = rail.overloadedTypical && !estimated;
          const color = danger ? "var(--jb-danger-text)" : over ? "var(--jb-warn-text)" : unknown.length || estimated ? "var(--jb-text-subtle)" : "var(--jb-success)";
          const usage = `${unknown.length ? rail.loads.length ? `${rail.loadPeakMa} + ?` : "?" : rail.loadPeakMa} / ${rail.limitMa} mA${estimated ? " est." : ""}`;
          const fullName = `${rail.sourceName} · ${rail.railLabel}`;
          const basis = estimated ? "Model estimate for planning; verify the board, regulator, supply and cable limits." : rail.limitBasis === "configured" ? "Configured current limit" : "Documented current limit";
          return <details key={JSON.stringify([rail.sourceBoardId, rail.railId])} class="jb-power-details jb-power-rail">
            <summary aria-label={`${fullName}: ${usage}${unknown.length ? ", incomplete" : ""}${over ? estimated ? ", above estimate" : ", above limit" : ""}`}>
              <span class="jb-power-rail-heading">
                <span class="jb-power-rail-name" title={fullName}>{fullName}</span>
                {over ? <span class="jb-power-flag" style={{ color }}>{estimated ? "Above estimate" : danger ? "Over limit" : "Peak over limit"}</span>
                  : unknown.length > 0 && <span class="jb-power-flag">Incomplete</span>}
              </span>
              <span class="jb-power-rail-reading">
                <span class="jb-power-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.round(rail.loadPeakMa / Math.max(1, rail.limitMa) * 100))}%`, background: color }} /></span>
                <span class="jb-power-usage" style={{ color }} title={basis}>{usage}</span>
              </span>
            </summary>
            <div class="jb-power-detail-body">
              <button type="button" class="jb-power-load" onClick={() => onFocusBoard?.(rail.sourceBoardId)}><span>{fullName}</span></button>
              <p class="jb-insp-muted-note">{basis}{unknown.length > 0 ? " Unspecified loads are excluded; this rail total is incomplete." : ""}</p>
              <div class="jb-power-scroll jb-power-loads">
                {rail.loads.map(load => <button key={load.boardId} type="button" class="jb-power-load"
                  onClick={() => onFocusBoard?.(load.boardId)}><span>{load.boardName}</span><span class="jb-power-load-current">{load.peakMa} mA{load.ratingBasis === "estimate" ? " est." : ""}</span></button>)}
                {unknown.map(load => <button key={load.boardId} type="button" class="jb-power-load"
                  onClick={() => onFocusBoard?.(load.boardId)}><span>{load.boardName}</span><span class="jb-power-load-current">Unspecified</span></button>)}
              </div>
            </div>
          </details>;
        })}
        {(hiddenRails > 0 || showAllRails && budget.rails.length > Math.max(3, overloaded.length)) && <button type="button" class="jb-power-more"
          aria-expanded={showAllRails} onClick={() => setShowAllRails(value => !value)}>
          {showAllRails ? "Show fewer rails" : `Show ${hiddenRails} more ${hiddenRails === 1 ? "rail" : "rails"}`}
        </button>}
      </div>}
    </div>
  );
}
