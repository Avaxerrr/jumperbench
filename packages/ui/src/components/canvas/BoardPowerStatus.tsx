import type { NormalizedBoard, NormalizedDiagram, Rect, SimulatedBoardState, SimulationInputState } from "@jumperbench/core";
import { PartUsbPowerControl, supportsUsbPowerControl } from "./PartUsbPowerControl.js";
import {usesProfileUsbSource,findWiredUsbPowerSource} from '@jumperbench/core';

interface Props {
  board: NormalizedBoard;
  diagram: NormalizedDiagram;
  input: SimulationInputState;
  state: SimulatedBoardState | undefined;
  rect: Rect;
  headerText: string;
  darkSurface: boolean;
  onToggleUsb: (id: string) => void;
}

/** One stable header row: the observed DC state and its optional simulated USB switch. */
export function BoardPowerStatus({ board, diagram, input, state, rect, headerText, darkSurface, onToggleUsb }: Props) {
  const hasUsb = supportsUsbPowerControl(board);
  const detail = state?.detail || "Power unknown";
  const usbSupplied=usesProfileUsbSource(diagram,board,input)||input.mcuUsbPower?.[board.id]!==false&&findWiredUsbPowerSource(diagram,board)!==null;
  const label = detail === "UNPOWERED" ? "Unpowered" : board.powerProfile?.kind==='system'&&state?.active&&Number.isFinite(state.voltageV)?`${state.voltageV!.toFixed(1)}V · ${usbSupplied?'USB':'EXT'}`:detail.replace(/ (USB|EXT)$/, " · $1");
  const danger = state && ["burnt", "overvoltage", "reversed", "short"].includes(state.status);
  const warning = state?.status === "overcurrent";
  const color = danger ? "#EF4444" : warning ? "#F59E0B" : state?.active ? "#10B981" : "#94A3B8";
  const x = rect.x + 8, y = rect.y + 28, width = rect.width - 16;
  const textWidth = Math.max(12, width - 21 - (hasUsb ? 66 : 0));
  const maxChars = Math.max(1, Math.floor(textWidth / 5.6));
  const display = label.length > maxChars ? label.slice(0, Math.max(0, maxChars - 1)).trimEnd() + "…" : label;

  return <g class="jb-board-power-strip" role="group" aria-label={`Simulated power for ${board.name}: ${detail}`}
    onPointerDown={event => event.stopPropagation()} onDblClick={event => event.stopPropagation()}>
    <title>{`Simulated board power: ${detail}${board.subtitle ? `\n${board.subtitle}` : ""}`}</title>
    <rect x={x} y={y} width={width} height="18" rx="4" fill={darkSurface ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)"} />
    <circle cx={x + 7} cy={y + 9} r="2.5" fill={color} />
    <text class="jb-board-power-reading" x={x + 14} y={y + 12} fill={headerText} font-size="9" font-family="var(--jb-mono)" font-weight="600">{display}</text>
    {hasUsb && <PartUsbPowerControl board={board} diagram={diagram} input={input} enabled
      x={x + width - 60} y={y} onToggle={onToggleUsb} />}
  </g>;
}
