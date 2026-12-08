import type { PartSimulationModel } from "../types.js";
const OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [],
    stamp({ board, iteration, voltage, findPin, numberProp, resistor, diode }) {
        if (board.pins.length < 2)
            return;
        const anodePin = findPin(/anode|^a$|\+/i, 0)!;
        const cathodePin = board.pins.find((p) => p.ref !== anodePin.ref) ?? board.pins[1]!;
        const a = anodePin.id;
        const b = cathodePin.id;
        const vf = numberProp("forwardVoltageV", 0.7);
        const vDiff = voltage(a) - voltage(b);
        if (iteration > 0 && vDiff >= vf - 0.08) {
            diode(a, b, vf, 5);
        }
        else {
            resistor(a, b, OPEN_RESISTANCE_OHMS);
        }
    },
};
