import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
const SOURCE_INTERNAL_OHMS = 0.5, WIRE_RESISTANCE_OHMS = 0.1, OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    connections: board => { const g = board.pins.find(p => p.role === "gnd"); return g ? board.pins.filter(p => p !== g).map(p => [g.id, p.id] as const) : []; },
    stamp({ board, voltage, findPin, numberProp, resistor, source }) {
        if (board.pins.length < 3)
            return;
        const inPin = findPin(/^in$|vin/i, 0)!;
        const gndPin = findPin(/^gnd$|^neg$|^-$|vss/i) ?? board.pins[1]!;
        const outPin = findPin(/^out$|vout/i, 2)!;
        const inIdx = inPin.id;
        const gIdx = gndPin.id;
        const outIdx = outPin.id;
        const outV = numberProp("outputVoltageV", 3.3);
        const vIn = voltage(inIdx) - voltage(gIdx);
        if (vIn >= outV + 0.5) {
            source(outIdx, gIdx, outV, SOURCE_INTERNAL_OHMS, { primary: false });
            // Couple regulator load current back to IN pin (linear LDO draws I_load + 5mA quiescent from IN)
            const iOutA = Math.max(0, (outV - (voltage(outIdx) - voltage(gIdx))) / SOURCE_INTERNAL_OHMS);
            const iInA = iOutA + 0.005;
            const rEqIn = Math.max(5, vIn / Math.max(0.005, iInA));
            resistor(inIdx, gIdx, rEqIn);
        }
        else {
            resistor(outIdx, gIdx, OPEN_RESISTANCE_OHMS);
        }
    },
    readout({ board, voltage, findPin, numberProp, driven: isDriven }) {
        let result: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        if (board.pins.length < 3)
            return result;
        const inPin = findPin(/^in$|vin/i, 0)!;
        const gndPin = findPin(/^gnd$|^neg$|^-$|vss/i) ?? board.pins[1]!;
        const outPin = findPin(/^out$|vout/i, 2)!;
        const vIn = (voltage(inPin.id) ?? 0) - (voltage(gndPin.id) ?? 0);
        const vOut = (voltage(outPin.id) ?? 0) - (voltage(gndPin.id) ?? 0);
        const outV = numberProp("outputVoltageV", 3.3);
        const active = vIn >= outV + 0.5 && isDriven(inPin.id);
        result = {
            boardId: board.id,
            status: active ? "powered" : "idle",
            active,
            voltageV: active ? Number(vOut.toFixed(2)) : 0,
            detail: active ? `REG ${vOut.toFixed(2)}V` : "NO IN",
        };
        return result;
    },
};
