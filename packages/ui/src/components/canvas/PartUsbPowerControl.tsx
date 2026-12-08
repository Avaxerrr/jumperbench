import type { NormalizedBoard, NormalizedDiagram, SimulationInputState } from "@jumperbench/core";
import { boardHasUsbPower, hasPartControl, isMcuUsbPowered, isPartController } from "@jumperbench/core";

interface Props {
  board: NormalizedBoard;
  diagram: NormalizedDiagram;
  input: SimulationInputState;
  enabled: boolean;
  x: number;
  y: number;
  onToggle: (id: string) => void;
}

/** The definition opts into this control; the simulation model owns its electrical effect. */
export function PartUsbPowerControl({ board, diagram, input, enabled, x, y, onToggle }: Props) {
  if (!enabled || !hasPartControl(board, "usbPower") || (isPartController(board) && !boardHasUsbPower(board))) return null;
  const active = input.mcuUsbPower?.[board.id] ?? isMcuUsbPowered(diagram, board, input);
  const toggle = () => onToggle(board.id);
  return <g role="button" tabindex={0} aria-label={`USB power for ${board.name}`} aria-pressed={active}
    style={{cursor:"pointer"}} onPointerDown={event => event.stopPropagation()}
    onClick={event => { event.stopPropagation(); toggle(); }}
    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); toggle(); } }}>
    <title>Toggle simulated USB power</title>
    <rect x={x} y={y} width="80" height="18" rx="9" fill={active ? "#065F46" : "#475569"} stroke="#FFFFFF" />
    <text x={x + 40} y={y + 12} text-anchor="middle" fill="#FFFFFF" font-size="10">USB {active ? "ON" : "OFF"}</text>
  </g>;
}
