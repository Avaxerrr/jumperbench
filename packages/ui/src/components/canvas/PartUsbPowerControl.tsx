import type { NormalizedBoard, NormalizedDiagram, SimulationInputState } from "@jumperbench/core";
import { boardHasUsbPower, hasPartControl, isMcuUsbPowered, isPartController } from "@jumperbench/core";

interface Props {
  board: NormalizedBoard;
  diagram: NormalizedDiagram;
  input: SimulationInputState;
  enabled: boolean;
  x: number;
  y: number;
  width?: number;
  onToggle: (id: string) => void;
}

export function supportsUsbPowerControl(board: NormalizedBoard): boolean {
  return hasPartControl(board, "usbPower") && (!isPartController(board) || boardHasUsbPower(board));
}

/** The definition opts into this control; the simulation model owns its electrical effect. */
export function PartUsbPowerControl({ board, diagram, input, enabled, x, y, width = 60, onToggle }: Props) {
  if (!enabled || !supportsUsbPowerControl(board)) return null;
  const active = input.mcuUsbPower?.[board.id] ?? isMcuUsbPowered(diagram, board, input);
  const toggle = () => onToggle(board.id);
  return <g class="jb-board-usb-control" role="button" tabindex={0} aria-label={`USB power for ${board.name}`} aria-pressed={active}
    style={{cursor:"pointer"}} onPointerDown={event => event.stopPropagation()}
    onDblClick={event => event.stopPropagation()}
    onClick={event => { event.stopPropagation(); toggle(); }}
    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); if (!event.repeat && !event.isComposing) toggle(); } }}>
    <title>Toggle simulated USB power</title>
    <rect x={x} y={y} width={width} height="18" rx="4" fill={active ? "#065F46" : "#475569"} stroke="#94A3B8" stroke-width="0.7" />
    <text x={x + width / 2} y={y + 12} text-anchor="middle" fill="#FFFFFF" font-size="9" font-weight="600">USB {active ? "ON" : "OFF"}</text>
  </g>;
}
