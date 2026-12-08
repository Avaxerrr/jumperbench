import type { PartSimulationModel } from "../types.js";
const OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length >= 3 ? [[board.pins[1]!.id, board.pins[2]!.id]] : [],
    stamp({ board, iteration, voltage, findPin, resistor, diode }) {
        if (board.pins.length < 3)
            return;
        const bPin = findPin(/base|^b$/i, 0)!;
        const cPin = findPin(/collector|^c$/i, 1)!;
        const ePin = findPin(/emitter|^e$/i, 2)!;
        const bIdx = bPin.id;
        const cIdx = cPin.id;
        const eIdx = ePin.id;
        const vbe = voltage(bIdx) - voltage(eIdx);
        if (iteration > 0 && vbe >= 0.65) {
            diode(bIdx, eIdx, 0.7, 100);
            resistor(cIdx, eIdx, 2.0);
        }
        else {
            resistor(bIdx, eIdx, OPEN_RESISTANCE_OHMS);
            resistor(cIdx, eIdx, OPEN_RESISTANCE_OHMS);
        }
    },
};
