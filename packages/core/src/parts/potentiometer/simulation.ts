import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
import { parseOhmsString } from "../propertyUtils.js";
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length >= 3 ? [[board.pins[0]!.id, board.pins[1]!.id], [board.pins[1]!.id, board.pins[2]!.id]] : [],
    stamp({ board, input, findPin, numberProp, resistor }) {
        if (board.pins.length < 3)
            return;
        const wiperPin = findPin(/wiper|^w$|mid|out|^2$/i, 1)!;
        const ends = board.pins.filter((p) => p.ref !== wiperPin.ref);
        if (ends.length >= 2) {
            const a = ends[0]!.id;
            const w = wiperPin.id;
            const b = ends[1]!.id;
            const totalOhms = numberProp("resistanceOhms", parseOhmsString(board.value) ?? 10000);
            const pos = Math.max(0, Math.min(1, input.potPosition[board.id] ?? 0.5));
            const rTop = Math.max(1, totalOhms * (1 - pos));
            const rBot = Math.max(1, totalOhms * pos);
            resistor(a, w, rTop);
            resistor(w, b, rBot);
        }
    },
    readout({ board, input, voltage, findPin }) {
        let state: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        const pos = Math.max(0, Math.min(1, input.potPosition[board.id] ?? 0.5));
        const wiperPin = findPin(/wiper|^w$|mid|out|^2$/i, 1);
        const vWiper = wiperPin ? (voltage(wiperPin.id) ?? null) : null;
        state = {
            boardId: board.id,
            status: "active",
            active: vWiper !== null,
            voltageV: vWiper ?? undefined,
            detail: vWiper !== null
                ? `${Math.round(pos * 100)}% · ${vWiper.toFixed(2)}V`
                : `${Math.round(pos * 100)}%`,
        };
        return state;
    },
};
