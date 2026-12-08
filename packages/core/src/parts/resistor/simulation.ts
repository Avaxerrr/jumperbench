import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
import { parseOhmsString } from "../propertyUtils.js";
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [],
    stamp({ board, numberProp, resistor }) {
        if (board.pins.length < 2)
            return;
        const a = board.pins[0]!.id;
        const b = board.pins[1]!.id;
        const ohms = numberProp("resistanceOhms", parseOhmsString(board.value) ?? 220);
        resistor(a, b, Math.max(0.1, ohms));
    },
    readout({ board, voltage, driven: isDriven, numberProp }) {
        let state: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        if (board.pins.length < 2)
            return state;
        const a = board.pins[0]!.id;
        const b = board.pins[1]!.id;
        const driven = isDriven(a) && isDriven(b);
        const ohms = numberProp("resistanceOhms", parseOhmsString(board.value) ?? 220);
        const vDrop = driven ? Math.abs((voltage(a) ?? 0) - (voltage(b) ?? 0)) : 0;
        const iMa = (vDrop / Math.max(0.1, ohms)) * 1000;
        state = {
            boardId: board.id,
            status: iMa >= 0.1 ? "active" : "idle",
            active: iMa >= 0.1,
            currentMa: Number(iMa.toFixed(1)),
            voltageV: Number(vDrop.toFixed(2)),
            detail: iMa >= 0.1 ? `${iMa.toFixed(1)} mA` : undefined,
        };
        return state;
    },
    continuity: board => {
        const raw = board.props?.resistanceOhms ?? parseOhmsString(board.value) ?? 220;
        return Number(raw) <= 50 && board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [];
    },
};
