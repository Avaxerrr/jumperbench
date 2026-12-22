import type { NormalizedBoard } from "../../schema.js";
import type { PartSimulationModel, PartConnections } from "../types.js";

// Calibrate the piecewise linear approximation to Kingbright's 1.9 V typical
// at 10 mA. The 15 ohm slope is a numerical assumption shared with LED models.
const slope = 15;
const knee = 1.9 - 0.01 * slope;
function paths(board: NormalizedBoard) {
  const commons = board.pins.filter(p => /^(COM3|DIG[1-4])$/.test(p.id));
  const lines = board.pins.filter(p => /^([A-G]|DP)$/.test(p.id));
  return commons.flatMap(c => lines.map(s => board.props?.common === "anode"
    ? [c.id, s.id] as const : [s.id, c.id] as const));
}

export const redSegments = (paths: (board: NormalizedBoard) => PartConnections): PartSimulationModel => ({
  connections: paths,
  stamp({ board, voltage, iteration, diode, resistor }) {
    for (const [a, k] of paths(board)) {
      if (iteration > 0 && voltage(a) - voltage(k) >= knee - 0.08) diode(a, k, knee, slope);
      else resistor(a, k, 1e8);
    }
  },
  readout({ board, voltage, driven, alerts }) {
    let currentMa = 0, peak = 0, lit = 0;
    for (const [a, k] of paths(board)) {
      if (!driven(a) || !driven(k)) continue;
      const ma = Math.max(0, ((voltage(a) ?? 0) - (voltage(k) ?? 0) - knee) * 1000 / slope);
      currentMa += ma;
      peak = Math.max(peak, ma);
      if (ma >= 0.4) lit++;
    }
    if (peak > 30) alerts.push({ boardId: board.id, severity: "error",
      message: board.name + " exceeds the 30 mA per-segment DC maximum. Check individual series resistors." });
    return { boardId: board.id, status: peak > 30 ? "overcurrent" : lit ? "lit" : "idle",
      active: lit > 0, currentMa: Number(currentMa.toFixed(1)), detail: lit + " segments conducting" };
  },
});

export const simulation = redSegments(paths);
