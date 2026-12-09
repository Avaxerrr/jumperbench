import { PartUsbPowerControl } from "./PartUsbPowerControl.js";
import { hasPartControl, isPartGpioPin } from "@jumperbench/core";
import type {
  ComputedDiagram,
  NetTraceResult,
  NormalizedPin,
  Point,
  ProposedWireEvaluation,
  SimulationInputState,
  SimulationResult,
  ThemeMode,
} from "@jumperbench/core";
import {
  getBoardProfile,
  getBoardSilhouetteStyle,
  getComponentGuide,
  isFramelessComponentKind,
  renderBoardSilhouetteMarkup,
  renderComponentGlyphMarkup,
  renderFramelessComponentMarkup,
  resolveBoardAccent,
  resolveComponentProps,
} from "@jumperbench/core";
import type { BenchLens } from "../../state/useBenchLenses.js";

function resolveLedGlowColor(raw: unknown): string {
  const s = typeof raw === "string" ? raw.toLowerCase() : "red";
  if (/green|lime|emerald/.test(s)) return "#22C55E";
  if (/blue|cyan|aqua/.test(s)) return "#3B82F6";
  if (/yellow|amber|orange/.test(s)) return "#FACC15";
  if (/white/.test(s)) return "#F8FAFC";
  if (/purple|violet|pink|magenta/.test(s)) return "#C084FC";
  return "#EF4444";
}

interface BoardLayerProps {
  computed: ComputedDiagram;
  lens: BenchLens;
  traceMode: boolean;
  simPowered: boolean;
  activeTrace: NetTraceResult | null;
  simulation: SimulationResult | null;
  simInput: SimulationInputState;
  probeMode: boolean;
  probeRedPin: string | null;
  probeBlackPin: string | null;
  dragOffsets: Record<string, Point> | null;
  activeFilterBoardIds: Set<string> | null;
  selectedBoardIds: Set<string>;
  highlightedPins: Set<string>;
  hoveredPinRef: string | null;
  wiringFromRef: string | null;
  proposedWireEval: ProposedWireEvaluation | null;
  allowUnsafeWiring: boolean;
  effectiveDragLocked: boolean;
  theme: ThemeMode;
  textPrimary: string;
  textMuted: string;
  pinHoleBg: string;
  pinRing: string;
  onStartBoardDrag: (boardId: string, rect: { x: number; y: number }, e: PointerEvent) => void;
  onEditBoard: (boardId: string) => void;
  onContextBoard?: (boardId: string, event: MouseEvent) => void;
  onContextPin?: (boardId: string, pinId: string, event: MouseEvent) => void;
  onSelectBoard?: (boardId: string) => void;
  onOpenBoardInfo: (boardId: string) => void;
  onEditPin: (boardId: string, pinId: string) => void;
  onHoverPin: (pin: NormalizedPin | null) => void;
  onSetWiringFrom: (pinRef: string | null, startPos?: Point) => void;
  onConnectPins: (fromRef: string, toRef: string) => boolean;
  onTracePin: (pinRef: string | null) => void;
  onToggleSimSwitch: (boardId: string) => void;
  onToggleSimMcuUsb: (boardId: string) => void;
  onCycleSimGpio: (pinRef: string) => void;
  onPlaceSimProbePin: (pinRef: string) => void;
}

export function BoardLayer({
  computed,
  lens,
  traceMode,
  simPowered,
  activeTrace,
  simulation,
  simInput,
  probeMode,
  probeRedPin,
  probeBlackPin,
  dragOffsets,
  activeFilterBoardIds,
  selectedBoardIds,
  highlightedPins,
  hoveredPinRef,
  wiringFromRef,
  proposedWireEval,
  allowUnsafeWiring,
  effectiveDragLocked,
  theme,
  textPrimary,
  textMuted,
  pinHoleBg,
  pinRing,
  onStartBoardDrag,
  onEditBoard,
  onContextBoard,
  onContextPin,
  onSelectBoard,
  onOpenBoardInfo,
  onEditPin,
  onHoverPin,
  onSetWiringFrom,
  onConnectPins,
  onTracePin,
  onToggleSimSwitch,
  onToggleSimMcuUsb,
  onCycleSimGpio,
  onPlaceSimProbePin,
}: BoardLayerProps) {
  return (
    <g>
      {computed.boards.map((pb) => {
        const { rect, board } = pb;
        const isFrameless = isFramelessComponentKind(board.kind);
        const accent = resolveBoardAccent(board.kind, board.color, theme);
        const silStyle = getBoardSilhouetteStyle(board, theme);
        const boardPinTextColor = isFrameless ? textPrimary : silStyle.pinLabelColor;
        const hasPartGuide = getComponentGuide(board) !== null;
        const hasDatasheet = getBoardProfile(board) !== null || hasPartGuide;

        const badgeText = rect.width >= 220 ? (board.value ?? board.voltage?.raw) : undefined;
        const badgeWidth = badgeText ? Math.max(36, badgeText.length * 7 + 12) : 0;
        const editBtnX = rect.x + rect.width - 22;
        const infoBtnX = hasDatasheet ? editBtnX - 21 : editBtnX;
        const badgeX = (hasDatasheet ? infoBtnX : editBtnX) - badgeWidth - 6;

        const traceDimmed =
          traceMode && activeTrace !== null && !activeTrace.boardIds.has(board.id);
        const filterDimmed =
          !traceMode &&
          activeFilterBoardIds !== null &&
          !activeFilterBoardIds.has(board.id);
        const boardOpacity = traceDimmed ? 0.3 : filterDimmed ? 0.18 : 1;
        const isSelected = selectedBoardIds.has(board.id);
        const simBoard =
          lens === "workbench" && simPowered ? simulation?.boardStates[board.id] : undefined;
        const isSimSwitchable =
          lens === "workbench" &&
          simPowered &&
          hasPartControl(board, "switch");

        const dragOff = dragOffsets?.[board.id];
        const handleDrag = (e: PointerEvent) => onStartBoardDrag(board.id, rect, e);

        return (
          <g
            key={board.id}
            data-board-id={board.id}
            class={isFrameless ? "jb-frameless-part" : undefined}
            transform={dragOff ? `translate(${dragOff.x}, ${dragOff.y})` : undefined}
            onContextMenu={event => {
              event.preventDefault(); event.stopPropagation();
              if (onContextBoard) onContextBoard(board.id, event);
              else if (lens === "workbench") onEditBoard(board.id);
            }}
            style={{
              opacity: boardOpacity,
              transition: dragOff ? "none" : "opacity 0.16s ease",
              willChange: dragOff ? "transform" : undefined,
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (lens === "build") onSelectBoard?.(board.id);
            }}
          >
            {isSelected && (
              <rect
                class="jb-board-selection-ring"
                x={rect.x - 5}
                y={rect.y - 5}
                width={rect.width + 10}
                height={rect.height + 10}
                rx={isFrameless ? 10 : 12}
                style={{ pointerEvents: "none" }}
              />
            )}
            <PartUsbPowerControl board={board} diagram={computed.diagram} input={simInput}
              enabled={lens === "workbench" && simPowered} x={rect.x + rect.width - 82} y={rect.y - 70}
              onToggle={onToggleSimMcuUsb} />
            {isFrameless ? (
              <>
                <rect
                  x={rect.x + 2}
                  y={rect.y + 2}
                  width={rect.width - 4}
                  height={rect.height - 4}
                  rx="8"
                  fill="transparent"
                  style={{
                    cursor: isSimSwitchable
                      ? "pointer"
                      : effectiveDragLocked
                        ? "default"
                        : "move",
                  }}
                  onPointerDown={handleDrag}
                  onDblClick={(e) => {
                    e.stopPropagation();
                    if (!isSimSwitchable) onEditBoard(board.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (onContextBoard) onContextBoard(board.id, e); else onEditBoard(board.id);
                  }}
                />
                <rect
                  class="jb-frameless-chrome"
                  x={rect.x + 2}
                  y={rect.y + 2}
                  width={rect.width - 4}
                  height={rect.height - 4}
                  rx="8"
                  fill="none"
                  stroke={accent.border}
                  stroke-width="1.5"
                  stroke-dasharray="4 3"
                  style={{ pointerEvents: "none" }}
                />

                <g
                  style={{ pointerEvents: "none" }}
                  dangerouslySetInnerHTML={{
                    __html: renderFramelessComponentMarkup(pb, theme),
                  }}
                />

                {hasPartGuide && (
                  <g
                    class="jb-frameless-chrome"
                    style={{ cursor: "pointer" }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenBoardInfo(board.id);
                    }}
                  >
                    <title>{board.name} Guide &amp; Electrical Specs</title>
                    <rect
                      x={rect.x + rect.width - 41}
                      y={rect.y + 2}
                      width="18"
                      height="18"
                      rx="5"
                      fill={accent.headerBg}
                    />
                    <text
                      x={rect.x + rect.width - 32}
                      y={rect.y + 15}
                      text-anchor="middle"
                      fill={accent.headerText}
                      font-size="11"
                      font-weight="700"
                      font-family="Georgia, serif"
                      font-style="italic"
                    >
                      i
                    </text>
                  </g>
                )}

                <g
                  class="jb-frameless-chrome"
                  style={{ cursor: "pointer" }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditBoard(board.id);
                  }}
                >
                  <title>Edit {board.name} settings and terminals</title>
                  <rect
                    x={rect.x + rect.width - 20}
                    y={rect.y + 2}
                    width="18"
                    height="18"
                    rx="5"
                    fill={accent.headerBg}
                  />
                  <text
                    x={rect.x + rect.width - 11}
                    y={rect.y + 15}
                    text-anchor="middle"
                    fill={accent.headerText}
                    font-size="11"
                    font-weight="700"
                  >
                    ✎
                  </text>
                </g>
              </>
            ) : (
              <>
                <g
                  filter="url(#jb-board-shadow)"
                  style={{ cursor: effectiveDragLocked ? "default" : "move" }}
                  onPointerDown={handleDrag}
                  onDblClick={(e) => {
                    e.stopPropagation();
                    onEditBoard(board.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (onContextBoard) onContextBoard(board.id, e); else onEditBoard(board.id);
                  }}
                  dangerouslySetInnerHTML={{
                    __html: renderBoardSilhouetteMarkup(pb, theme),
                  }}
                />

                <g
                  style={{ cursor: effectiveDragLocked ? "pointer" : "move" }}
                  onPointerDown={handleDrag}
                  onDblClick={(e) => {
                    e.stopPropagation();
                    onEditBoard(board.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (onContextBoard) onContextBoard(board.id, e); else onEditBoard(board.id);
                  }}
                >
                  {(() => {
                    const rightEdge = badgeText
                      ? badgeX
                      : (hasDatasheet ? infoBtnX : editBtnX) - 2;
                    const availW = Math.max(36, rightEdge - (rect.x + 12) - 4);
                    const isNarrow = rect.width < 215;
                    const fontSize = isNarrow ? 11 : 13;
                    const charW = isNarrow ? 6.6 : 7.8;
                    const maxChars = Math.max(5, Math.floor(availW / charW));
                    const titleDisplay =
                      board.name.length > maxChars
                        ? `${board.name.slice(0, maxChars - 1).trimEnd()}…`
                        : board.name;
                    const subAvailW = Math.max(40, rect.width - 24);
                    const subMaxChars = Math.max(8, Math.floor(subAvailW / 5.8));
                    const subDisplay =
                      board.subtitle && board.subtitle.length > subMaxChars
                        ? `${board.subtitle.slice(0, subMaxChars - 1).trimEnd()}…`
                        : board.subtitle;
                    return (
                      <>
                        <title>{board.name}</title>
                        <text
                          x={rect.x + 12}
                          y={rect.y + 21}
                          fill={silStyle.headerText}
                          font-size={fontSize}
                          font-weight="700"
                        >
                          {titleDisplay}
                        </text>
                        {subDisplay && (
                          <text
                            x={rect.x + 12}
                            y={rect.y + 37}
                            fill={silStyle.headerText}
                            opacity="0.86"
                            font-size="10"
                          >
                            {subDisplay}
                          </text>
                        )}
                      </>
                    );
                  })()}

                  {badgeText && (
                    <g>
                      <rect
                        x={badgeX}
                        y={rect.y + 9}
                        width={badgeWidth}
                        height="18"
                        rx="9"
                        fill={silStyle.badgeBg}
                      />
                      <text
                        x={badgeX + badgeWidth / 2}
                        y={rect.y + 21.5}
                        text-anchor="middle"
                        fill={silStyle.badgeText}
                        font-size="10"
                        font-weight="700"
                      >
                        {badgeText}
                      </text>
                    </g>
                  )}

                  {hasDatasheet && (
                    <g
                      class="jb-board-hdr-btn"
                      style={{ cursor: "pointer" }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBoardInfo(board.id);
                      }}
                    >
                      <title>{board.name} Pinout &amp; Datasheet Info (Capabilities, Strapping Pins)</title>
                      <rect
                        x={infoBtnX - 2}
                        y={rect.y + 8}
                        width="18"
                        height="18"
                        rx="5"
                        fill={silStyle.darkSurface ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.12)"}
                      />
                      <text
                        x={infoBtnX + 7}
                        y={rect.y + 21}
                        text-anchor="middle"
                        fill={silStyle.headerText}
                        font-size="11"
                        font-weight="700"
                        font-family="Georgia, serif"
                        font-style="italic"
                      >
                        i
                      </text>
                    </g>
                  )}

                  <g
                    class="jb-board-hdr-btn"
                    style={{ cursor: "pointer" }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditBoard(board.id);
                    }}
                  >
                    <title>Edit {board.name} settings and terminals</title>
                    <rect
                      x={editBtnX - 2}
                      y={rect.y + 8}
                      width="18"
                      height="18"
                      rx="5"
                      fill={silStyle.darkSurface ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.12)"}
                    />
                    <text
                      x={editBtnX + 7}
                      y={rect.y + 21}
                      text-anchor="middle"
                      fill={silStyle.headerText}
                      font-size="11"
                      font-weight="700"
                    >
                      ✎
                    </text>
                  </g>
                </g>

                {(() => {
                  const cardGlyph = renderComponentGlyphMarkup(
                    board,
                    rect.x + rect.width / 2,
                    rect.y + rect.height - 24,
                    theme,
                  );
                  return cardGlyph ? (
                    <g
                      style={{ pointerEvents: "none" }}
                      dangerouslySetInnerHTML={{ __html: cardGlyph }}
                    />
                  ) : null;
                })()}
              </>
            )}

            {/* Terminal Pin Contact Holes with Tactile Hover Halo & Live Guardrail Verdict */}
            {pb.pins.map((pp) => {
              const isUnused = pp.pin.unused;
              const isHighlighted = highlightedPins.has(pp.pin.ref);
              const isHovered = hoveredPinRef === pp.pin.ref;
              const isWiringSource = wiringFromRef === pp.pin.ref;
              const isWiringTarget = Boolean(wiringFromRef && isHovered && !isWiringSource);
              const isTraceStart = activeTrace?.startPinRef === pp.pin.ref;

              const roleColor =
                pp.pin.role === "power_5v" || pp.pin.role === "power_vin"
                  ? "#DC2626"
                  : pp.pin.role === "power_3v3"
                    ? "#EA580C"
                    : pp.pin.role === "gnd"
                      ? theme === "light"
                        ? "#18181B"
                        : "#94A3B8"
                      : pinRing;

              const targetBlocked =
                isWiringTarget &&
                proposedWireEval?.status === "block" &&
                (!allowUnsafeWiring ||
                  proposedWireEval.ruleId === "self-pin" ||
                  proposedWireEval.ruleId === "duplicate-wire");
              const targetWarn =
                isWiringTarget &&
                (proposedWireEval?.status === "warn" ||
                  (proposedWireEval?.status === "block" && allowUnsafeWiring && !targetBlocked));
              const targetReady = isWiringTarget && proposedWireEval?.status === "ok";

              const haloColor = targetBlocked
                ? "#EF4444"
                : targetWarn
                  ? "#F59E0B"
                  : targetReady || isWiringSource
                    ? "#22C55E"
                    : isTraceStart
                      ? "#F59E0B"
                      : "#38BDF8";

              const pinFill = targetBlocked
                ? "#EF4444"
                : targetWarn
                  ? "#F59E0B"
                  : targetReady || isWiringSource
                    ? "#22C55E"
                    : isTraceStart
                      ? "#F59E0B"
                      : isHighlighted
                        ? "#2563EB"
                        : isHovered
                          ? "#38BDF8"
                          : pinHoleBg;

              const pinStroke =
                targetBlocked || targetWarn || targetReady || isWiringSource || isHighlighted || isHovered
                  ? "#FFFFFF"
                  : roleColor;

              const pinRadius =
                targetBlocked || targetWarn || targetReady || isWiringSource
                  ? 7
                  : isHighlighted || isHovered
                    ? 6.4
                    : 5.2;

              const isSimGpioPin = lens === "workbench" && simPowered && !probeMode && !traceMode && isPartGpioPin(board, pp.pin);
              const gpioDrive = lens === "workbench" && simPowered && isPartGpioPin(board, pp.pin) ? simInput.gpioDrive[pp.pin.ref] : undefined;
              const isProbeRed = lens === "workbench" && probeMode && probeRedPin === pp.pin.ref;
              const isProbeBlack = lens === "workbench" && probeMode && probeBlackPin === pp.pin.ref;

              const labelText = pp.pin.row
                ? `${pp.pin.label} [${pp.pin.row}]`
                : pp.pin.label;

              return (
                <g
                  key={pp.pin.ref}
                  class="jb-pin-group"
                  aria-label={labelText}
                  data-pin-ref={pp.pin.ref}
                  opacity={isUnused && !isHovered ? 0.55 : 1}
                  style={{
                    cursor: targetBlocked
                      ? "not-allowed"
                      : traceMode || probeMode
                        ? "pointer"
                        : "crosshair",
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseEnter={() => onHoverPin(pp.pin)}
                  onMouseLeave={() => onHoverPin(null)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSetWiringFrom(null);
                    if (onContextPin) onContextPin(board.id, pp.pin.id, e);
                    else if (lens === "workbench") onEditPin(board.id, pp.pin.id);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (lens !== "workbench") return;
                    if (probeMode) {
                      onPlaceSimProbePin(pp.pin.ref);
                      return;
                    }
                    if (traceMode) {
                      onTracePin(pp.pin.ref);
                      return;
                    }
                    if (simPowered && e.shiftKey && isSimGpioPin) {
                      onCycleSimGpio(pp.pin.ref);
                      return;
                    }
                    if (!wiringFromRef) {
                      onSetWiringFrom(pp.pin.ref, { x: pp.x, y: pp.y });
                    } else if (wiringFromRef === pp.pin.ref) {
                      onSetWiringFrom(null);
                    } else {
                      const connected = onConnectPins(wiringFromRef, pp.pin.ref);
                      if (connected) {
                        onSetWiringFrom(null);
                      }
                    }
                  }}
                >
                  {/* Generous invisible hit area */}
                  <title>{labelText}</title>
                  {pp.connector ? (
                    <rect x={pp.x - pp.connector.width / 2 - 3} y={pp.y - pp.connector.height / 2 - 3}
                      width={pp.connector.width + 6} height={pp.connector.height + 6} rx="4" fill="transparent" />
                  ) : <circle cx={pp.x} cy={pp.y} r="11" fill="transparent" />}

                  {/* Tactile hover / wiring glow halo */}
                  {(isHovered || isWiringSource) && (
                    <circle
                      class="jb-pin-halo"
                      cx={pp.x}
                      cy={pp.y}
                      r={isWiringTarget || isWiringSource ? 12 : 10.5}
                      fill={haloColor}
                      fill-opacity={targetBlocked ? 0.28 : 0.22}
                      stroke={haloColor}
                      stroke-width="1.4"
                      stroke-opacity="0.7"
                    />
                  )}

                  {/* 2-Probe Multimeter Red (+) / Black (-) marker */}
                  {(isProbeRed || isProbeBlack) && (
                    <g style={{ pointerEvents: "none" }}>
                      <circle
                        cx={pp.x}
                        cy={pp.y}
                        r="10"
                        fill={isProbeRed ? "#DC2626" : "#18181B"}
                        stroke="#FFFFFF"
                        stroke-width="1.8"
                      />
                      <text
                        x={pp.x}
                        y={pp.y + 3.5}
                        text-anchor="middle"
                        fill="#FFFFFF"
                        font-size="11"
                        font-family="var(--jb-mono)"
                        font-weight="900"
                      >
                        {isProbeRed ? "+" : "−"}
                      </text>
                    </g>
                  )}

                  {/* MCU GPIO Drive badge in Simulate lens */}
                  {gpioDrive && !isProbeRed && !isProbeBlack && (
                    <g style={{ pointerEvents: "none" }}>
                      <circle
                        cx={pp.x}
                        cy={pp.y}
                        r="8.5"
                        fill={gpioDrive === "high" ? "#10B981" : "#3B82F6"}
                        stroke="#FFFFFF"
                        stroke-width="1.5"
                      />
                      <text
                        x={pp.x}
                        y={pp.y + 3.2}
                        text-anchor="middle"
                        fill="#FFFFFF"
                        font-size="9"
                        font-family="var(--jb-mono)"
                        font-weight="800"
                      >
                        {gpioDrive === "high" ? "H" : "L"}
                      </text>
                    </g>
                  )}

                  {/* Main pin pad / contact hole (rounded metallic rectangle for USB port, circle for header pins) */}
                  {!gpioDrive && !isProbeRed && !isProbeBlack && (
                    pp.connector ? (
                      <rect class="jb-connector-outline" x={pp.x - pp.connector.width / 2 - 2} y={pp.y - pp.connector.height / 2 - 2}
                        width={pp.connector.width + 4} height={pp.connector.height + 4} rx="4" fill="none"
                        stroke={haloColor} stroke-width="2"
                        opacity={isHovered || isHighlighted || isWiringSource || isWiringTarget ? 1 : 0}
                        style={{ pointerEvents: "none" }} />
                    ) : pp.pin.role === "usb_power" ? (() => {
                      const isHoriz = pp.pin.side === "top" || pp.pin.side === "bottom";
                      const w = isHoriz ? 18 : 11;
                      const h = isHoriz ? 11 : 18;
                      const jackFill =
                        targetBlocked
                          ? "#EF4444"
                          : targetWarn
                            ? "#F59E0B"
                            : targetReady || isWiringSource
                              ? "#10B981"
                              : isHovered || isHighlighted
                                ? "#38BDF8"
                                : theme === "light"
                                  ? "#E2E8F0"
                                  : "#334155";
                      const jackStroke =
                        targetBlocked || targetWarn || targetReady || isWiringSource || isHovered || isHighlighted
                          ? "#FFFFFF"
                          : theme === "light"
                            ? "#475569"
                            : "#CBD5E1";
                      return (
                        <g class="jb-pin-pad">
                          <rect
                            x={pp.x - w / 2}
                            y={pp.y - h / 2}
                            width={w}
                            height={h}
                            rx="3"
                            fill={jackFill}
                            stroke={jackStroke}
                            stroke-width="1.8"
                          />
                          {/* Inner USB receptacle tongue */}
                          <line
                            x1={isHoriz ? pp.x - 5 : pp.x}
                            y1={isHoriz ? pp.y : pp.y - 5}
                            x2={isHoriz ? pp.x + 5 : pp.x}
                            y2={isHoriz ? pp.y : pp.y + 5}
                            stroke={theme === "light" ? "#1E293B" : "#F8FAFC"}
                            stroke-width="1.8"
                            stroke-linecap="round"
                            opacity="0.8"
                          />
                        </g>
                      );
                    })() : pp.pin.role === "barrel_power" ? (() => {
                      const barrelFill =
                        targetBlocked
                          ? "#EF4444"
                          : targetWarn
                            ? "#F59E0B"
                            : targetReady || isWiringSource
                              ? "#10B981"
                              : isHovered || isHighlighted
                                ? "#38BDF8"
                                : theme === "light"
                                  ? "#334155"
                                  : "#1E293B";
                      const barrelStroke =
                        targetBlocked || targetWarn || targetReady || isWiringSource || isHovered || isHighlighted
                          ? "#FFFFFF"
                          : theme === "light"
                            ? "#64748B"
                            : "#CBD5E1";
                      return (
                        <g class="jb-pin-pad">
                          {/* Larger coaxial metallic outer barrel sleeve */}
                          <circle
                            cx={pp.x}
                            cy={pp.y}
                            r="8.2"
                            fill={barrelFill}
                            stroke={barrelStroke}
                            stroke-width="2"
                          />
                          {/* Inner coaxial sleeve recess */}
                          <circle
                            cx={pp.x}
                            cy={pp.y}
                            r="4.6"
                            fill="#09090B"
                            opacity="0.72"
                          />
                          {/* Center positive metallic pin */}
                          <circle
                            cx={pp.x}
                            cy={pp.y}
                            r="2.1"
                            fill="#F8FAFC"
                          />
                        </g>
                      );
                    })() : (
                      <circle
                        class="jb-pin-pad"
                        cx={pp.x}
                        cy={pp.y}
                        r={pinRadius}
                        fill={pinFill}
                        stroke={pinStroke}
                        stroke-width="2.2"
                      />
                    )
                  )}

                  {pp.connector || pb.hidePinLabels ? null : isFrameless || pb.terminalLayout === "servo-connector" ? (() => {
                    const bottomPins = pb.pins.filter((p) => p.pin.side === "bottom");
                    const bottomIdx =
                      pp.pin.side === "bottom"
                        ? bottomPins.findIndex((p) => p.pin.id === pp.pin.id)
                        : -1;
                    let lx =
                      pp.pin.side === "left"
                        ? pp.x + 8
                        : pp.pin.side === "right"
                          ? pp.x - 8
                          : pp.x;
                    let ly = pp.pin.side === "top" ? pp.y - 10 : pp.y - 8;
                    let anchor: "start" | "end" | "middle" =
                      pp.pin.side === "left"
                        ? "start"
                        : pp.pin.side === "right"
                          ? "end"
                          : "middle";
                    if (pb.terminalLayout) {
                      lx = pp.x;
                      ly = pp.y + 18;
                      anchor = "middle";
                    } else if (pp.pin.side === "bottom" && bottomPins.length >= 2) {
                      if (bottomIdx === 0) {
                        lx = pp.x - 9;
                        ly = pp.y + 3;
                        anchor = "end";
                      } else if (bottomIdx === bottomPins.length - 1) {
                        lx = pp.x + 9;
                        ly = pp.y + 3;
                        anchor = "start";
                      } else {
                        ly = pp.y + 15;
                      }
                    }
                    return (
                      <text
                        x={lx}
                        y={ly}
                        text-anchor={anchor}
                        fill={isUnused && !isHovered ? textMuted : boardPinTextColor}
                        font-size="9.5"
                        font-family="var(--jb-mono)"
                        font-weight={isHovered || isHighlighted ? "800" : "700"}
                      >
                        {labelText}
                      </text>
                    );
                  })() : (
                    <>
                      {pp.pin.side === "left" && (
                        <text
                          x={pp.x + 11}
                          y={pp.y + 4}
                          text-anchor="start"
                          fill={isUnused && !isHovered ? textMuted : boardPinTextColor}
                          font-size="11.5"
                          font-family="var(--jb-mono)"
                          font-weight={isHighlighted || isHovered ? "800" : "600"}
                        >
                          {labelText}
                        </text>
                      )}
                      {pp.pin.side === "right" && (
                        <text
                          x={pp.x - 11}
                          y={pp.y + 4}
                          text-anchor="end"
                          fill={isUnused && !isHovered ? textMuted : boardPinTextColor}
                          font-size="11.5"
                          font-family="var(--jb-mono)"
                          font-weight={isHighlighted || isHovered ? "800" : "600"}
                        >
                          {labelText}
                        </text>
                      )}
                      {pp.pin.side === "top" && (
                        <text
                          x={pp.x}
                          y={pp.y + 18}
                          text-anchor="middle"
                          fill={isUnused && !isHovered ? textMuted : boardPinTextColor}
                          font-size="10.5"
                          font-family="var(--jb-mono)"
                          font-weight={isHighlighted || isHovered ? "800" : "600"}
                        >
                          {labelText}
                        </text>
                      )}
                      {pp.pin.side === "bottom" && (
                        <text
                          x={pp.x}
                          y={pp.y - 11}
                          text-anchor="middle"
                          fill={isUnused && !isHovered ? textMuted : boardPinTextColor}
                          font-size="10.5"
                          font-family="var(--jb-mono)"
                          font-weight={isHighlighted || isHovered ? "800" : "600"}
                        >
                          {labelText}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            })}

            {/* Live DC Simulation visual overlays (LED glow, burnt alert, switch pill, USB 5V plug, live readout) */}
            {lens === "workbench" && simPowered && simBoard && (() => {
              const cx = rect.x + rect.width / 2;
              const isLed = hasPartControl(board, "ledColor");
              const ledGlowY = rect.y + 21;
              const ledColor = isLed
                ? resolveLedGlowColor(resolveComponentProps(board).color ?? board.value)
                : "#10B981";
              const isDanger =
                simBoard.status === "burnt" ||
                simBoard.status === "overvoltage" ||
                simBoard.status === "reversed" ||
                simBoard.status === "short";
              const isWarn = simBoard.status === "overcurrent";
              const isLit = isLed && (simBoard.status === "lit" || simBoard.status === "overcurrent");
              const showBadge = Boolean(simBoard.detail);

              const pillText = isSimSwitchable
                ? simBoard.active
                  ? "ON"
                  : "OFF"
                : simBoard.detail ?? "";
              const pillW = Math.max(42, pillText.length * 6.4 + 14);
              const hasTopPins = pb.pins.some((p) => p.pin.side === "top");
              const isBottomOnlyLed =
                isLed && pb.pins.length > 0 && pb.pins.every((p) => p.pin.side === "bottom");
              const topConnectors = pb.pins.filter((p) => p.connector && p.dy < 0);
              const pillY = topConnectors.length > 0
                ? Math.min(...topConnectors.map((p) => p.y - p.connector!.height / 2)) - 22
                : hasTopPins || isBottomOnlyLed ? rect.y - 30 : rect.y - 14;
              const pillBg = isDanger
                ? "#DC2626"
                : isWarn
                  ? "#D97706"
                  : isSimSwitchable
                    ? simBoard.active
                      ? "#059669"
                      : "#475569"
                    : simBoard.active
                      ? "#065F46"
                      : "#334155";

              return (
                <g style={{ pointerEvents: "none" }}>
                  {/* Glowing LED radial aura centered on the LED dome */}
                  {isLit && (
                    <g style={{ pointerEvents: "none" }}>
                      <circle
                        cx={cx}
                        cy={ledGlowY}
                        r="30"
                        fill={ledColor}
                        opacity={(simBoard.brightness ?? 0.8) * 0.24}
                      />
                      <circle
                        cx={cx}
                        cy={ledGlowY}
                        r="19"
                        fill={ledColor}
                        opacity={(simBoard.brightness ?? 0.8) * 0.44}
                      />
                      <circle
                        cx={cx}
                        cy={ledGlowY}
                        r="10"
                        fill="#FFFFFF"
                        opacity={(simBoard.brightness ?? 0.8) * 0.52}
                      />
                    </g>
                  )}

                  {/* Burnt LED charred ring */}
                  {isLed && simBoard.status === "burnt" && (
                    <circle
                      class="jb-sim-pulse"
                      cx={cx}
                      cy={ledGlowY}
                      r="20"
                      fill="#DC2626"
                      fill-opacity="0.28"
                      stroke="#EF4444"
                      stroke-width="2"
                      stroke-dasharray="4 3"
                    />
                  )}

                  {/* Compact live status pill (clickable on switches/buttons!) */}
                  {showBadge && (
                    <g
                      style={{
                        pointerEvents: isSimSwitchable ? "auto" : "none",
                        cursor: isSimSwitchable ? "pointer" : "default",
                      }}
                      class={isDanger ? "jb-sim-pulse" : undefined}
                      onPointerDown={isSimSwitchable ? (e) => e.stopPropagation() : undefined}
                      onClick={
                        isSimSwitchable
                          ? (e) => {
                              e.stopPropagation();
                              onToggleSimSwitch(board.id);
                            }
                          : undefined
                      }
                    >
                      {isSimSwitchable && <title>Click to toggle switch ON (Closed) / OFF (Open)</title>}
                      <rect
                        x={cx - pillW / 2}
                        y={pillY}
                        width={pillW}
                        height="16"
                        rx="8"
                        fill={pillBg}
                        stroke="#FFFFFF"
                        stroke-width="1"
                      />
                      <text
                        x={cx}
                        y={pillY + 11}
                        text-anchor="middle"
                        fill="#FFFFFF"
                        font-size="9"
                        font-family="var(--jb-mono)"
                        font-weight="800"
                      >
                        {pillText}
                      </text>
                    </g>
                  )}
                </g>
              );
            })()}
          </g>
        );
      })}
    </g>
  );
}
