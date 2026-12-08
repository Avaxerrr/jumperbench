import { getPartPowerSources } from "../parts/registry.js";
import type { NormalizedBoard, NormalizedPin } from "../schema.js";
import { getPsuChannel } from "../powerSupply.js";
import { resolveComponentProps } from "../parts/properties.js";

export function isPositivePower(pin: NormalizedPin): boolean {
  return (
    pin.role === "power_5v" ||
    pin.role === "power_3v3" ||
    pin.role === "power_vin" ||
    pin.role === "power_vcc"
  );
}

export function resolvePinRailVoltage(pin: NormalizedPin, board: NormalizedBoard): number | null {
  if (pin.role === "gnd") return 0;
  const source = getPartPowerSources(board).find(source => source.pinId === pin.id);
  if (source) return source.voltageV;
  const channel = getPsuChannel(board, pin.id);
  if (channel) return channel.voltageV;
  // Prioritize explicit typed output voltage on power sources over default pin role
  if (board.kind === "battery") {
    const v = Number(resolveComponentProps(board).nominalVoltageV);
    if (Number.isFinite(v) && v > 0) return v;
  }
  if (board.kind === "psu" || board.kind === "regulator") {
    const v = Number(resolveComponentProps(board).outputVoltageV);
    if (Number.isFinite(v) && v > 0) return v;
  }
  if (pin.role === "power_5v") return 5.0;
  if (pin.role === "power_3v3") return 3.3;
  const range = pin.voltage ?? board.voltage;
  if (range) return range.max;
  return null;
}
