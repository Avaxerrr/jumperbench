import type {
  ComputedDiagram,
  NetTraceResult,
  Point,
  ProposedWireEvaluation,
  SimulationResult,
  ThemeMode,
} from "@jumperbench/core";
import { resolveWireColor } from "@jumperbench/core";
import type { BenchLens } from "../../state/useBenchLenses.js";

interface WireLayerProps {
  computed: ComputedDiagram;
  lens: BenchLens;
  traceMode: boolean;
  simPowered: boolean;
  activeTrace: NetTraceResult | null;
  simulation: SimulationResult | null;
  dragOffsets: Record<string, Point> | null;
  visibleWireIds: Set<string>;
  focusWireId: string | null;
  connectionWireIds?: Set<string> | null;
  selectedWireId: string | null;
  wiredKeys: Set<string>;
  errorWireIds: Set<string>;
  warnWireIds: Set<string>;
  knifeHitWireIds: Set<string>;
  disconnectPreviewWireIds?: Set<string>;
  colorOverrides: Record<string, string>;
  theme: ThemeMode;
  bg: string;
  wiringStartPos: Point | null;
  cursorWorld: Point | null;
  proposedWireEval: ProposedWireEvaluation | null;
  allowUnsafeWiring: boolean;
  onHoverWire: (wireId: string | null) => void;
  onSelectWire: (wireId: string | null) => void;
  onContextWire?: (id: string, event: MouseEvent) => void;
  isolateTrace?: boolean;
  onOpenWireActions: (wireId: string) => void;
  onQuickToggleWired: (stableKey: string) => void;
  onBreakWire: (wireId: string) => void;
  onTracePin: (pinRef: string | null) => void;
  suppressContextMenu?: () => boolean;
}

export function WireLayer({
  computed,
  lens,
  traceMode,
  simPowered,
  activeTrace,
  simulation,
  dragOffsets,
  visibleWireIds,
  focusWireId,
  connectionWireIds = null,
  selectedWireId,
  wiredKeys,
  errorWireIds,
  warnWireIds,
  knifeHitWireIds,
  disconnectPreviewWireIds,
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
  onContextWire, isolateTrace,
  onQuickToggleWired,
  onBreakWire,
  onTracePin,
  suppressContextMenu,
}: WireLayerProps) {
  return (
    <g>
      {computed.wires.map((rw, idx) => {
        if (isolateTrace && activeTrace && !activeTrace.wireIds.has(rw.wire.id)) return null;
        const inTab = visibleWireIds.has(rw.wire.id);
        const isTraced = activeTrace ? activeTrace.wireIds.has(rw.wire.id) : false;
        const isIsolated =
          traceMode ? isTraced : focusWireId === rw.wire.id;
        const isDimmed =
          traceMode
            ? activeTrace !== null && !isTraced
            : connectionWireIds !== null ? !connectionWireIds.has(rw.wire.id) && !isIsolated : !inTab || (focusWireId !== null && !isIsolated);

        const isWired = wiredKeys.has(rw.wire.stableKey);
        const isError = errorWireIds.has(rw.wire.id);
        const disconnectPreview = disconnectPreviewWireIds?.has(rw.wire.id) ?? false;
        const isKnifeHit = knifeHitWireIds.has(rw.wire.id) || disconnectPreview;

        const fromPinObj = computed.diagram.pinMap.get(rw.wire.fromRef);
        const toPinObj = computed.diagram.pinMap.get(rw.wire.toRef);
        const isUsbCable =
          fromPinObj?.role === "usb_power" && toPinObj?.role === "usb_power";
        const isBarrelCable =
          fromPinObj?.role === "barrel_power" && toPinObj?.role === "barrel_power";
        const isThickCord = isUsbCable || isBarrelCable;

        const resolved = resolveWireColor(
          colorOverrides[rw.wire.stableKey] ??
            (isUsbCable && !rw.wire.color
              ? "usb"
              : isBarrelCable && !rw.wire.color
                ? "barrel"
                : rw.wire.color),
          [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
          theme,
          idx,
        );

        const fromOff = dragOffsets?.[rw.wire.fromBoardId];
        const toOff = dragOffsets?.[rw.wire.toBoardId];
        let activePathD = rw.pathD;
        if (fromOff || toOff) {
          const fPin = computed.pinPositions.get(rw.wire.fromRef);
          const tPin = computed.pinPositions.get(rw.wire.toRef);
          if (fPin && tPin) {
            const x1 = fPin.x + (fromOff?.x ?? 0);
            const y1 = fPin.y + (fromOff?.y ?? 0);
            const x2 = tPin.x + (toOff?.x ?? 0);
            const y2 = tPin.y + (toOff?.y ?? 0);
            const midX = Math.round((x1 + x2) / 2);
            activePathD = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
          }
        }

        const simWire = lens === "workbench" && simPowered ? simulation?.wireStates[rw.wire.id] : undefined;
        const simEnergized = Boolean(simPowered && simulation?.powered && simWire?.energized && simWire.direction !== 0);
        const simFlowDuration = simEnergized && simWire
          ? `${Math.max(0.28, Math.min(2.2, 1.35 / Math.pow(Math.max(0.2, simWire.currentMa) / 5, 0.45))).toFixed(2)}s`
          : undefined;

        const opacity =
          disconnectPreviewWireIds?.size ? (disconnectPreview ? 1 : 0.12) : traceMode
            ? isDimmed
              ? 0.12
              : 1
            : connectionWireIds !== null
              ? isIsolated ? 1 : connectionWireIds.has(rw.wire.id) ? (lens === "build" && isWired ? 0.65 : 1) : 0.1
              : !inTab
              ? 0.08
              : isDimmed
                ? 0.14
                : lens === "build" && isWired && !isIsolated
                  ? 0.55
                  : 1;

        return (
          <g
            key={rw.wire.id}
            data-wire-id={rw.wire.id}
            data-traced={isTraced}
            data-disconnect-preview={disconnectPreview}
            data-knife-preview={knifeHitWireIds.has(rw.wire.id)}
            data-connection-highlighted={connectionWireIds?.has(rw.wire.id) ?? false}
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
              if (suppressContextMenu?.()) return;
              if (onContextWire && lens === "workbench") { onContextWire(rw.wire.id, e); return; }
              onSelectWire(rw.wire.id);
              onOpenWireActions(rw.wire.id);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (traceMode) {
                onTracePin(rw.wire.fromRef);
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
              if (!traceMode) onOpenWireActions(rw.wire.id);
            }}
          >
            {/* Generous invisible hit area */}
            <path
              d={activePathD}
              fill="none"
              stroke="transparent"
              stroke-width="14"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            {/* Crossing clearance halo */}
            <path
              d={activePathD}
              fill="none"
              stroke={bg}
              stroke-width={isIsolated ? 10 : isThickCord ? 10.5 : 7.5}
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            {/* Outer casing */}
            <path
              d={activePathD}
              fill="none"
              stroke={isKnifeHit ? "#EF4444" : isTraced ? "#F59E0B" : resolved.casing}
              stroke-width={isThickCord ? isKnifeHit || isIsolated ? 8.2 : 7.5 : isKnifeHit || isIsolated ? 7.2 : 5}
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            {/* Wire core */}
            <path
              d={activePathD}
              fill="none"
              stroke={isKnifeHit ? "#FCA5A5" : resolved.stroke}
              stroke-width={isThickCord ? isKnifeHit || isIsolated ? 5.3 : 4.8 : isKnifeHit || isIsolated ? 4.6 : 3.2}
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-dasharray={isKnifeHit ? "6 4" : isError ? "8 4" : undefined}
            />
            {/* Live DC current flow pulse overlay in Simulate lens */}
            {simEnergized && simWire && (
              <path
                d={activePathD}
                fill="none"
                stroke={simulation?.shortCircuit ? "#FCA5A5" : "#FEF08A"}
                stroke-width="2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-dasharray="5 19"
                class={simWire.direction > 0 ? "jb-wire-flow-fwd" : "jb-wire-flow-rev"}
                style={{ "--jb-flow-dur": simFlowDuration, pointerEvents: "none" } as Record<string, string | undefined>}
              />
            )}
          </g>
        );
      })}

      {/* Overlay layer for safety (!) and wired (✓) badges so crossing wires never slice them */}
      {computed.wires.map((rw) => {
        const inTab = connectionWireIds !== null ? connectionWireIds.has(rw.wire.id) || focusWireId === rw.wire.id : visibleWireIds.has(rw.wire.id);
        if (isolateTrace && activeTrace && !activeTrace.wireIds.has(rw.wire.id)) return null;
        if (!inTab && !activeTrace?.wireIds.has(rw.wire.id)) return null;
        const isIsolated =
          traceMode
            ? activeTrace?.wireIds.has(rw.wire.id) ?? false
            : focusWireId === rw.wire.id;
        const isDimmed =
          traceMode
            ? activeTrace !== null && !isIsolated
            : connectionWireIds !== null ? !connectionWireIds.has(rw.wire.id) && !isIsolated : focusWireId !== null && !isIsolated;
        const isError = errorWireIds.has(rw.wire.id);
        const isWarn = warnWireIds.has(rw.wire.id);
        const isWired = lens === "build" && wiredKeys.has(rw.wire.stableKey);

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
