import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
const OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length >= 3 ? [[board.pins[1]!.id, board.pins[2]!.id]] : [],
    stamp({ board, iteration, voltage, findPin, numberProp, resistor }) {
        if (board.pins.length < 3)
            return;
        const gPin = findPin(/gate|^g$/i, 0)!;
        const dPin = findPin(/drain|^d$/i, 1)!;
        const sPin = findPin(/source|^s$/i, 2)!;
        const gIdx = gPin.id;
        const dIdx = dPin.id;
        const sIdx = sPin.id;
        const vth = numberProp("vgsThresholdV", 2.0);
        const rdsOn = Math.max(0.2, numberProp("rdsOnOhms", 0.5));
        const vgs = voltage(gIdx) - voltage(sIdx);
        if (iteration > 0 && vgs >= vth) {
            resistor(dIdx, sIdx, rdsOn);
        }
        else {
            resistor(dIdx, sIdx, OPEN_RESISTANCE_OHMS);
        }
    },
    readout({ board, voltage, driven: isDriven, findPin, numberProp }) {
        let state: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        if (board.pins.length < 3)
            return state;
        const gPin = findPin(/gate|^g$/i, 0)!;
        const sPin = findPin(/source|^s$/i, 2)!;
        const gIdx = gPin.id;
        const sIdx = sPin.id;
        const driven = isDriven(gIdx) && isDriven(sIdx);
        const vth = numberProp("vgsThresholdV", 2.0);
        const vgs = driven ? (voltage(gIdx) ?? 0) - (voltage(sIdx) ?? 0) : 0;
        const on = vgs >= vth;
        state = {
            boardId: board.id,
            status: on ? "closed" : "open",
            active: on,
            voltageV: Number(vgs.toFixed(2)),
            detail: on ? `ON (Vgs ${vgs.toFixed(1)}V)` : "OFF",
        };
        return state;
    },
};
