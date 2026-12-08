import type { PartSimulationModel } from "../types.js";
/** Steady-state resistive load. Add nonlinear/time-dependent behavior only with a suitable model. */
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length === 2 ? [["A", "B"]] : [],
    stamp({ resistor, numberProp }) { resistor("A", "B", Math.max(1, numberProp("resistanceOhms", 1000))); },
    readout({ board, voltage, numberProp }) {
        const a = voltage("A"), b = voltage("B");
        const volts = a === null || b === null ? 0 : Math.abs(a - b);
        const currentMa = volts / Math.max(1, numberProp("resistanceOhms", 1000)) * 1000;
        return { boardId: board.id, status: currentMa > 0.1 ? "active" : "idle", active: currentMa > 0.1,
            currentMa, voltageV: volts, detail: `${currentMa.toFixed(1)} mA` };
    },
    // Meter continuity is optional and independent of the visual trace policy.
    continuity: board => Number(board.props?.resistanceOhms ?? 1000) <= 50 ? [["A", "B"]] : [],
};
