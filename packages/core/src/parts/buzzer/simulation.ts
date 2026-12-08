import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [],
    stamp({ board, resistor }) {
        if (board.pins.length < 2)
            return;
        const a = board.pins[0]!.id;
        const b = board.pins[1]!.id;
        const loadOhms = board.kind === "motor" ? 20 : 50;
        resistor(a, b, loadOhms);
    },
    readout({ board, voltage, driven: isDriven }) {
        let state: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        if (board.pins.length >= 2) {
            const a = board.pins[0]!.id;
            const b = board.pins[1]!.id;
            const driven = isDriven(a) && isDriven(b);
            const vDiff = driven ? (voltage(a) ?? 0) - (voltage(b) ?? 0) : 0;
            const active = board.kind === "buzzer" ? vDiff >= 1.5 : Math.abs(vDiff) >= 1.5;
            state = {
                boardId: board.id,
                status: active ? "active" : "idle",
                active,
                voltageV: Number(vDiff.toFixed(2)),
                detail: active
                    ? board.kind === "buzzer"
                        ? `BEEP ${vDiff.toFixed(1)}V`
                        : `SPIN ${Math.abs(vDiff).toFixed(1)}V`
                    : "OFF",
            };
        }
        return state;
    },
};
