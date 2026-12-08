import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
const WIRE_RESISTANCE_OHMS = 0.1;
const OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    connections: (board, input) => input.switchClosed[board.id] && board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [],
    stamp({ board, input, findPin, resistor }) {
        const closed = Boolean(input.switchClosed[board.id]);
        if (board.pins.length === 3) {
            const com = findPin(/com|^c$|^2$/i, 1)!;
            const noPin = findPin(/^no$|^1$/i, 0)!;
            const ncPin = findPin(/^nc$|^3$/i, 2)!;
            const cIdx = com.id;
            const target = closed ? noPin : ncPin;
            const tIdx = target.id;
            resistor(cIdx, tIdx, WIRE_RESISTANCE_OHMS);
        }
        else if (board.pins.length >= 2) {
            const a = board.pins[0]!.id;
            const b = board.pins[1]!.id;
            if (closed) {
                resistor(a, b, WIRE_RESISTANCE_OHMS);
            }
            else {
                resistor(a, b, OPEN_RESISTANCE_OHMS);
            }
        }
    },
    readout({ board, input }) {
        let state: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        const closed = Boolean(input.switchClosed[board.id]);
        state = {
            boardId: board.id,
            status: closed ? "closed" : "open",
            active: closed,
            detail: closed ? "CLOSED" : "OPEN",
        };
        return state;
    },
    continuity: (board, input) => input.switchClosed[board.id] && board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [],
};
