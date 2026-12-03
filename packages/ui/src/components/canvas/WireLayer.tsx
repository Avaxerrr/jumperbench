import type {
  ComputedDiagram,
  NetTraceResult,
  Point,
  ProposedWireEvaluation,
  ThemeMode,
} from "@jumperbench/core";
import { resolveWireColor } from "@jumperbench/core";
import type { BenchLens } from "../../state/useBenchLenses.js";

interface WireLayerProps {
  computed: ComputedDiagram;
  lens: BenchLens;
  activeTrace: NetTraceResult | null;
  visibleWireIds: Set<string>;
  focusWireId: string | null;
  selectedWireId: string | null;
  wiredKeys: Set<string>;
  errorWireIds: Set<string>;
  warnWireIds: Set<string>;
  knifeHitWireIds: Set<string>;
  colorOverrides: Record<string, string>;
  theme: ThemeMode;
  bg: string;
  wiringStartPos: Point | null;
  cursorWorld: Point | null;
  proposedWireEval: ProposedWireEvaluation | null;
  allowUnsafeWiring: boolean;
  onHoverWire: (wireId: string | null) => void;
  onSelectWire: (wireId: string | null) => void;
  onOpenWireActions: (wireId: string) => void;
  onQuickToggleWired: (stableKey: string) => void;
  onBreakWire: (wireId: string) => void;
  onTracePin: (pinRef: string | null) => void;
}

export function WireLayer({
  computed,
  lens,
  activeTrace,
  visibleWireIds,
  focusWireId,
  selectedWireId,
  wiredKeys,
  errorWireIds,
  warnWireIds,
  knifeHitWireIds,
  colorOverrides,
  theme,
  bg,
  wiringStartPos,
  cursorWorld,
  proposedWireEval,
  allowUnsafeWiring,
  onHoverWire,
  onSelectWire,
  onOpenWireActions,
  onQuickToggleWired,
  onBreakWire,
  onTracePin,
}: WireLayerProps) {
  return (
    <g>
      {computed.wires.map((rw, idx) => {
        const inTab = visibleWireIds.has(rw.wire.id);
        const isTraced = activeTrace ? activeTrace.wireIds.has(rw.wire.id) : false;
        const isIsolated =
          lens === "trace" ? isTraced : focusWireId === rw.wire.id;
        const isDimmed =
          lens === "trace"
            ? activeTrace !== null && !isTraced
            : !inTab || (focusWireId !== null && !isIsolated);

        const isWired = wiredKeys.has(rw.wire.stableKey);
        const isError = errorWireIds.has(rw.wire.id);
        const isKnifeHit = knifeHitWireIds.has(rw.wire.id);

        const resolved = resolveWireColor(
          colorOverrides[rw.wire.stableKey] ?? rw.wire.color,
          [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
          theme,
          idx,
        );

        const opacity =
          lens === "trace"
            ? isDimmed
              ? 0.12
              : 1
            : !inTab
              ? 0.08
              : isDimmed
                ? 0.14
                : isWired && !isIsolated
                  ? 0.55
                  : 1;

        return (
          <g
            key={rw.wire.id}
            style={{
              opacity,
              cursor: "pointer",
              transition: "opacity 0.14s ease",
            }}
            onMouseEnter={() => {
              if (lens === "workbench") onHoverWire(rw.wire.id);
            }}
            onMouseLeave={() => {
              if (lens === "workbench") onHoverWire(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if ((e.ctrlKey || e.metaKey) && lens === "workbench") {
                onBreakWire(rw.wire.id);
                return;
              }
              onSelectWire(rw.wire.id);
              onOpenWireActions(rw.wire.id);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (lens === "trace") {
                onTracePin(rw.wire.fromRef);
                return;
              }
              if (e.altKey && lens === "workbench") {
                onBreakWire(rw.wire.id);
                return;
              }
              if (e.shiftKey) {
                onQuickToggleWired(rw.wire.stableKey);
                return;
              }
              if (selectedWireId === rw.wire.id) {
                onOpenWireActions(rw.wire.id);
              } else {
                onSelectWire(rw.wire.id);
              }
            }}
            onDblClick={(e) => {
              e.stopPropagation();
              if (lens !== "trace") onOpenWireActions(rw.wire.id);
            }}
          >
            {/* Generous invisible hit area */}
            <path
              d={rw.pathD}
              fill="none"
              stroke="transparent"
              stroke-width="14"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            {/* Crossing clearance halo */}
            <path
              d={rw.pathD}
              fill="none"
              stroke={bg}
              stroke-width={isIsolated ? 9.5 : 7.5}
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            {/* Outer casing */}
            <path
              d={rw.pathD}
              fill="none"
              stroke={isKnifeHit ? "#EF4444" : isTraced ? "#F59E0B" : resolved.casing}
              stroke-width={isKnifeHit || isIsolated ? 6.8 : 5}
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            {/* Wire core */}
            <path
              d={rw.pathD}
              fill="none"
              stroke={isKnifeHit ? "#FCA5A5" : resolved.stroke}
              stroke-width={isKnifeHit || isIsolated ? 4.4 : 3.2}
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-dasharray={isKnifeHit ? "6 4" : isError ? "8 4" : undefined}
            />
          </g>
        );
      })}

      {/* Overlay layer for safety (!) and wired (✓) badges so crossing wires never slice them */}
      {computed.wires.map((rw) => {
        const inTab = visibleWireIds.has(rw.wire.id);
        if (!inTab) return null;
        const isIsolated =
          lens === "trace"
            ? activeTrace?.wireIds.has(rw.wire.id) ?? false
            : focusWireId === rw.wire.id;
        const isDimmed =
          lens === "trace"
            ? activeTrace !== null && !isIsolated
            : focusWireId !== null && !isIsolated;
        const isError = errorWireIds.has(rw.wire.id);
        const isWarn = warnWireIds.has(rw.wire.id);
        const isWired = wiredKeys.has(rw.wire.stableKey);

        if (!isError && !isWarn && !isWired) return null;

        return (
          <g
            key={`badge-${rw.wire.id}`}
            style={{ opacity: isDimmed ? 0.18 : 1, pointerEvents: "none" }}
          >
            {isError || isWarn ? (
              <>
                <circle
                  cx={rw.labelPoint.x}
                  cy={rw.labelPoint.y}
                  r="8"
                  fill={isError ? "#DC2626" : "#D97706"}
                  stroke={bg}
                  stroke-width="2"
                />
                <text
                  x={rw.labelPoint.x}
                  y={rw.labelPoint.y + 3.5}
                  text-anchor="middle"
                  fill="#FFFFFF"
                  font-size="10"
                  font-weight="700"
                >
                  !
                </text>
              </>
            ) : (
              <>
                <circle
                  cx={rw.labelPoint.x}
                  cy={rw.labelPoint.y}
                  r="7"
                  fill="#16A34A"
                  stroke={bg}
                  stroke-width="1.5"
                />
                <text
                  x={rw.labelPoint.x}
                  y={rw.labelPoint.y + 3}
                  text-anchor="middle"
                  fill="#FFFFFF"
                  font-size="9"
                  font-weight="700"
                >
                  ✓
                </text>
              </>
            )}
          </g>
        );
      })}

      {/* Live manual pin-to-pin wiring preview line with real-time safety guardrail coloring */}
      {wiringStartPos && cursorWorld && (() => {
        const isBlocked =
          proposedWireEval?.status === "block" &&
          (!allowUnsafeWiring ||
            proposedWireEval.ruleId === "self-pin" ||
            proposedWireEval.ruleId === "duplicate-wire");
        const isWarn =
          proposedWireEval?.status === "warn" ||
          (proposedWireEval?.status === "block" && allowUnsafeWiring && !isBlocked);
        const isReady = proposedWireEval?.status === "ok";
        const previewColor = isBlocked
          ? "#EF4444"
          : isWarn
            ? "#F59E0B"
            : isReady
              ? "#22C55E"
              : "#3B82F6";
        return (
          <g style={{ pointerEvents: "none" }}>
            <line
              x1={wiringStartPos.x}
              y1={wiringStartPos.y}
              x2={cursorWorld.x}
              y2={cursorWorld.y}
              stroke={previewColor}
              stroke-width="7.5"
              stroke-linecap="round"
              opacity="0.22"
            />
            <line
              x1={wiringStartPos.x}
              y1={wiringStartPos.y}
              x2={cursorWorld.x}
              y2={cursorWorld.y}
              stroke={previewColor}
              stroke-width="3"
              stroke-dasharray={isBlocked ? "5 4" : "7 4"}
              stroke-linecap="round"
            />
          </g>
        );
      })()}
    </g>
  );
}
