import type { PowerBudgetReport, SimulationResult } from "@jumperbench/core";
import { IconZap } from "./Icons.js";

export function DynamicPowerBudgetCard({
  budget,
  simPowered,
  simulation,
  onFocusBoard,
}: {
  budget: PowerBudgetReport;
  simPowered: boolean;
  simulation: SimulationResult | null;
  onFocusBoard?: (boardId: string) => void;
}) {
  const unknownLoads = budget.unknownLoads ?? [];
  const estLabel =
    budget.totalTypicalMa > 0 || budget.totalPeakMa > 0
      ? budget.totalTypicalMa === budget.totalPeakMa
        ? `Est. ${budget.totalTypicalMa} mA${unknownLoads.length ? " + unknown" : ""}`
        : `Est. ${budget.totalTypicalMa}–${budget.totalPeakMa} mA${unknownLoads.length ? " + unknown" : ""}`
      : unknownLoads.length ? "Current unspecified" : null;

  return (
    <div class="jb-insp-card">
      <div class="jb-insp-card-head">
        <span class="jb-popover-section-title" style={{ marginBottom: 0 }}>
          Power Summary
        </span>
        <strong
          style={{ fontFamily: "var(--jb-mono)", fontSize: "12px" }}
          class={
            simulation?.shortCircuit
              ? "jb-text-danger"
              : simPowered
                ? "jb-text-success"
                : ""
          }
        >
          {simPowered && simulation
            ? simulation.shortCircuit
              ? "SHORT!"
              : `${simulation.totalCurrentMa.toFixed(1)} mA simulated`
            : "Power OFF"}
        </strong>
      </div>

      {/* Active power sources and declared / estimated load draw */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "6px",
          flexWrap: "wrap",
        }}
      >
        <div class="jb-insp-sources" style={{ flex: 1, minWidth: 0 }}>
          {budget.activeSources.length > 0 ? (
            budget.activeSources.map((src) => (
              <button
                key={JSON.stringify([src.boardId, src.sourcePinId ?? src.kind])}
                type="button"
                class="jb-insp-source-chip"
                onClick={() => onFocusBoard?.(src.boardId)}
                title={`Power source: ${src.name} (${src.voltageLabel}, ${src.maxMa} mA ${src.limitBasis === "estimate" ? "model estimate; verify hardware limits" : src.limitBasis === "configured" ? "configured limit" : "documented limit"}). Click to locate.`}
              >
                <IconZap size={10} style={{ color: "#10B981" }} />
                <span class="jb-insp-source-name">{src.name}</span>
                <span class="jb-insp-source-meta">{src.voltageLabel}{src.limitBasis === "estimate" ? " · est." : ""}</span>
              </button>
            ))
          ) : (
            <span class="jb-insp-muted-note">
              No active supply — enable an output or add a bench PSU or battery.
            </span>
          )}
        </div>
        {estLabel && (
          <span
            style={{
              fontFamily: "var(--jb-mono)",
              fontSize: "10.5px",
              color: "var(--jb-text-subtle)",
              whiteSpace: "nowrap",
            }}
            title={`Typical–peak planning draw from declared component data${budget.hasEstimatedDraw ? " and model estimates" : ""}. Unspecified controller current is excluded.`}
          >
            {estLabel}
          </span>
        )}
      </div>
      {unknownLoads.length > 0 && (
        <span class="jb-insp-muted-note">
          Current not specified: {unknownLoads.map(load => load.boardName).join(", ")}. Excluded from totals.
        </span>
      )}

      {/* Per-rail dynamic utilization bars */}
      {budget.rails.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "5px", paddingTop: "2px" }}>
          {budget.rails.map((rail) => {
            const unknownRailLoads = rail.unknownLoads ?? [];
            const estimatedLimit = rail.limitBasis === "estimate";
            const uncertain = estimatedLimit || unknownRailLoads.length > 0;
            const pct = Math.min(100, Math.round((rail.loadPeakMa / Math.max(1, rail.limitMa)) * 100));
            const barColor = rail.overloadedTypical && !estimatedLimit
              ? "#DC2626"
              : rail.overloadedPeak
                ? "#D97706"
                : uncertain ? "var(--jb-text-subtle)" : "#10B981";
            return (
              <div
                key={JSON.stringify([rail.sourceBoardId, rail.railId])}
                style={{ display: "flex", flexDirection: "column", gap: "3px" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px" }}>
                  <span
                    title={estimatedLimit ? "Model estimate for planning; verify the board, regulator, supply and cable limits." : rail.limitBasis === "configured" ? "Configured current limit" : "Documented current limit"}
                    style={{
                      fontWeight: 550,
                      color: "var(--jb-text-muted)",
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {rail.sourceName} · {rail.railLabel}
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--jb-mono)",
                      fontWeight: 700,
                      flexShrink: 0,
                      color: rail.overloadedTypical && !estimatedLimit
                        ? "var(--jb-danger-text)"
                        : rail.overloadedPeak
                          ? "var(--jb-warn-text)"
                          : "var(--jb-text-subtle)",
                    }}
                  >
                    {unknownRailLoads.length ? rail.loads.length ? `${rail.loadPeakMa} + ?` : "?" : rail.loadPeakMa} / {rail.limitMa} mA{estimatedLimit ? " est." : ""}
                  </span>
                </div>
                {unknownRailLoads.length > 0 && (
                  <span class="jb-insp-muted-note">
                    Unspecified load: {unknownRailLoads.map(load => load.boardName).join(", ")}. Rail total is incomplete.
                  </span>
                )}
                <div
                  style={{
                    height: "3.5px",
                    borderRadius: "999px",
                    background: "var(--jb-border)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: "100%",
                      background: barColor,
                      borderRadius: "999px",
                      transition: "width 0.16s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
