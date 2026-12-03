import { useState } from "preact/hooks";
import type { ComputedDiagram, ThemeMode } from "@jumperbench/core";
import { computePowerBudget, resolveWireColor } from "@jumperbench/core";
import { IconCheckList, IconCpu, IconGithub, IconLocate, IconRotateCcw, IconX } from "./Icons.js";

interface WireChecklistProps {
  computed: ComputedDiagram;
  visibleWireIds: Set<string>;
  selectedWireId: string | null;
  wiredKeys: Set<string>;
  colorOverrides: Record<string, string>;
  theme: ThemeMode;
  floating?: boolean;
  activeTab?: "checklist" | "bom";
  onChangeTab?: (tab: "checklist" | "bom") => void;
  onToggleWired: (stableKey: string) => void;
  onSelectWire: (wireId: string | null) => void;
  onHoverWire: (wireId: string | null) => void;
  onOpenColorPicker: (wireId: string) => void;
  onFocusBoard: (boardId: string) => void;
  onClearChecklist: () => void;
  onClose?: () => void;
}

export function WireChecklist({
  computed,
  visibleWireIds,
  selectedWireId,
  wiredKeys,
  colorOverrides,
  theme,
  floating = false,
  activeTab,
  onChangeTab,
  onToggleWired,
  onSelectWire,
  onHoverWire,
  onOpenColorPicker,
  onFocusBoard,
  onClearChecklist,
  onClose,
}: WireChecklistProps) {
  const [internalTab, setInternalTab] = useState<"checklist" | "bom">("checklist");
  const sidebarTab = activeTab ?? internalTab;
  const setSidebarTab = (next: "checklist" | "bom") => {
    setInternalTab(next);
    onChangeTab?.(next);
  };

  const visibleWires = computed.wires.filter((rw) => visibleWireIds.has(rw.wire.id));
  const wiredVisible = visibleWires.filter((rw) => wiredKeys.has(rw.wire.stableKey)).length;
  const pct =
    visibleWires.length > 0 ? Math.round((wiredVisible / visibleWires.length) * 100) : 0;

  // Build auto-counted Jumper Wire BOM
  const jumperCounts = new Map<
    string,
    { label: string; stroke: string; casing: string; count: number }
  >();
  computed.wires.forEach((rw, idx) => {
    const resolved = resolveWireColor(
      colorOverrides[rw.wire.stableKey] ?? rw.wire.color,
      [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
      theme,
      idx,
    );
    const key = resolved.label;
    const existing = jumperCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      jumperCounts.set(key, {
        label: resolved.label,
        stroke: resolved.stroke,
        casing: resolved.casing,
        count: 1,
      });
    }
  });
  const sortedJumpers = Array.from(jumperCounts.values()).sort((a, b) => b.count - a.count);

  return (
    <aside
      class={`jb-sidebar ${floating ? "jb-sidebar-floating" : ""}`}
      aria-label="Wiring checklist and parts inspector"
      onClick={(e) => e.stopPropagation()}
    >
      <div class="jb-sidebar-header">
        <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "9px" }}>
          <div class="jb-sidebar-tabs" style={{ flex: 1, marginBottom: 0 }}>
            <button
              type="button"
              class={`jb-sidebar-tab ${sidebarTab === "checklist" ? "jb-sidebar-tab-active" : ""}`}
              onClick={() => setSidebarTab("checklist")}
            >
              <IconCheckList size={13} />
              <span>
                Checklist ({wiredVisible}/{visibleWires.length})
              </span>
            </button>
            <button
              type="button"
              class={`jb-sidebar-tab ${sidebarTab === "bom" ? "jb-sidebar-tab-active" : ""}`}
              onClick={() => setSidebarTab("bom")}
            >
              <IconCpu size={13} />
              <span>Parts ({computed.boards.length})</span>
            </button>
          </div>
          {floating && onClose && (
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-icon-sm"
              onClick={onClose}
              title="Close checklist"
              aria-label="Close checklist"
            >
              <IconX size={14} />
            </button>
          )}
        </div>

        {sidebarTab === "checklist" && (
          <>
            <div class="jb-sidebar-title-row">
              <strong style={{ fontSize: "11.5px", color: "var(--jb-text-muted)" }}>
                Desk Progress — {pct}%
              </strong>
              {wiredKeys.size > 0 && (
                <button
                  type="button"
                  class="jb-btn jb-btn-ghost jb-btn-sm"
                  onClick={onClearChecklist}
                  title="Uncheck all wires"
                >
                  <IconRotateCcw size={12} />
                  <span>Reset</span>
                </button>
              )}
            </div>
            <div class="jb-progress-track">
              <div class="jb-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
      </div>

      {sidebarTab === "checklist" ? (
        <div class="jb-wire-list">
          {visibleWires.map((rw, idx) => {
            const isWired = wiredKeys.has(rw.wire.stableKey);
            const isSelected = selectedWireId === rw.wire.id;
            const resolved = resolveWireColor(
              colorOverrides[rw.wire.stableKey] ?? rw.wire.color,
              [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
              theme,
              idx,
            );
            const fromPin = computed.diagram.pinMap.get(rw.wire.fromRef);
            const toPin = computed.diagram.pinMap.get(rw.wire.toRef);
            const fromDisplay = fromPin
              ? `${rw.wire.fromBoardId}.${fromPin.label}`
              : rw.wire.fromRef;
            const toDisplay = toPin
              ? `${rw.wire.toBoardId}.${toPin.label}`
              : rw.wire.toRef;

            return (
              <div
                key={rw.wire.id}
                class={`jb-wire-card ${isSelected ? "jb-wire-card-selected" : ""} ${isWired ? "jb-wire-card-wired" : ""}`}
                onMouseEnter={() => onHoverWire(rw.wire.id)}
                onMouseLeave={() => onHoverWire(null)}
                onClick={() => onSelectWire(isSelected ? null : rw.wire.id)}
              >
                <div class="jb-wire-row">
                  <input
                    type="checkbox"
                    class="jb-checkbox"
                    checked={isWired}
                    aria-label={`Mark ${fromDisplay} to ${toDisplay} as wired`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleWired(rw.wire.stableKey)}
                  />
                  <button
                    type="button"
                    class="jb-swatch-btn"
                    style={{
                      backgroundColor: resolved.stroke,
                      borderColor: resolved.casing,
                    }}
                    title={`Color: ${resolved.label} — click to edit wire`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenColorPicker(rw.wire.id);
                    }}
                  />
                  <span
                    class="jb-wire-endpoints"
                    style={{ textDecoration: isWired ? "line-through" : "none" }}
                    title={`${fromDisplay} → ${toDisplay}`}
                  >
                    {fromDisplay} → {toDisplay}
                  </span>
                </div>

                <div class="jb-wire-meta">
                  <span>{resolved.label}</span>
                  <span>
                    {fromPin?.row || toPin?.row
                      ? `${fromPin?.row ?? "—"} → ${toPin?.row ?? "—"}`
                      : rw.wire.groups.slice(0, 2).join(" · ")}
                  </span>
                </div>

                {rw.wire.note && <div class="jb-wire-note">{rw.wire.note}</div>}
              </div>
            );
          })}
        </div>
      ) : (() => {
        const powerBudget = computePowerBudget(computed.diagram);
        return (
        <div class="jb-wire-list">
          {powerBudget.totalPeakMa > 0 && (
            <div class="jb-bom-group">
              <h4 class="jb-popover-section-title">
                Estimated Power Budget (Datasheet)
              </h4>
              <div class="jb-bom-row">
                <span>Total Bench Draw</span>
                <strong style={{ fontFamily: "var(--jb-mono)", fontSize: "11.5px" }}>
                  {powerBudget.totalTypicalMa} mA typ · {powerBudget.totalPeakMa} mA peak
                </strong>
              </div>
              {powerBudget.rails.map((rail) => {
                const pct = Math.min(100, Math.round((rail.loadPeakMa / Math.max(1, rail.limitMa)) * 100));
                const barColor = rail.overloadedTypical
                  ? "#DC2626"
                  : rail.overloadedPeak
                    ? "#D97706"
                    : "#10B981";
                return (
                  <div
                    key={`${rail.sourceBoardId}-${rail.railLabel}`}
                    class="jb-bom-row"
                    style={{ flexDirection: "column", alignItems: "stretch", gap: "4px" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px" }}>
                      <span style={{ fontWeight: 600 }}>
                        {rail.sourceName} · {rail.railLabel}
                      </span>
                      <span
                        style={{
                          fontFamily: "var(--jb-mono)",
                          fontWeight: 700,
                          color: rail.overloadedTypical
                            ? "var(--jb-danger-text)"
                            : rail.overloadedPeak
                              ? "var(--jb-warn-text)"
                              : "var(--jb-text-muted)",
                        }}
                      >
                        {rail.loadPeakMa} / {rail.limitMa} mA
                      </span>
                    </div>
                    <div
                      style={{
                        height: "4px",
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
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div class="jb-bom-group">
            <h4 class="jb-popover-section-title">
              Boards &amp; Parts ({computed.boards.length}) — Click to Locate
            </h4>
            {computed.boards.map((pb) => {
              const detail = pb.board.value ?? pb.board.voltage?.raw ?? pb.board.kind;
              return (
                <button
                  key={pb.board.id}
                  type="button"
                  class="jb-bom-row jb-bom-row-clickable"
                  onClick={() => onFocusBoard(pb.board.id)}
                  title={`Center viewport on ${pb.board.name}`}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {pb.board.name}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                      {detail} · {pb.pins.length} pins
                    </div>
                  </div>
                  <IconLocate size={14} style={{ color: "var(--jb-text-subtle)" }} />
                </button>
              );
            })}
          </div>

          <div class="jb-bom-group">
            <h4 class="jb-popover-section-title">
              Jumper Wires Needed ({computed.wires.length} total)
            </h4>
            {sortedJumpers.map((j) => (
              <div key={j.label} class="jb-bom-row">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <span
                    class="jb-dot"
                    style={{
                      backgroundColor: j.stroke,
                      borderColor: j.casing,
                      width: "12px",
                      height: "12px",
                    }}
                  />
                  <span>{j.label}</span>
                </span>
                <strong style={{ fontFamily: "var(--jb-mono)" }}>{j.count}×</strong>
              </div>
            ))}
          </div>
        </div>
        );
      })()}

      {/* Non-intrusive Developer Attribution Footer */}
      <footer class="jb-sidebar-footer">
        <span>JumperBench v0.1.0</span>
        <a
          href="https://github.com/Avaxerrr/jumperbench"
          target="_blank"
          rel="noopener noreferrer"
          class="jb-dev-link"
          title="View JumperBench source repository by Avaxerrr on GitHub"
        >
          <IconGithub size={13} />
          <span>Avaxerrr</span>
        </a>
      </footer>
    </aside>
  );
}
