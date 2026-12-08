import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
const SOURCE_INTERNAL_OHMS = 0.5, WIRE_RESISTANCE_OHMS = 0.1, OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    connections: board => [["VCC", "GND"], ["COM", "NO"], ["COM", "NC"]].filter(pair => pair.every(id => board.pins.some(p => p.id.toUpperCase() === id))) as [
        string,
        string
    ][],
    stamp({ voltage, findPin, resistor, state: modelState }) {
        const vccPin = findPin(/^vcc$/i);
        const gndPin = findPin(/^gnd$|^neg$|^-$|vss/i);
        const inPin = findPin(/^in$/i);
        const comPin = findPin(/^com$/i);
        const noPin = findPin(/^no$/i);
        const ncPin = findPin(/^nc$/i);
        let energized = false;
        if (vccPin && gndPin && inPin) {
            const vccIdx = vccPin.id;
            const gIdx = gndPin.id;
            const inIdx = inPin.id;
            const vSup = voltage(vccIdx) - voltage(gIdx);
            const vIn = voltage(inIdx) - voltage(gIdx);
            if (vSup >= 3.8 && vIn >= 2.0) {
                energized = true;
                // SRD-05VDC coil ~70 Ohms (~71 mA at 5V)
                resistor(vccIdx, gIdx, 70);
            }
            else if (vSup >= 3.8) {
                // Idle indicator/optocoupler draw (~2 mA)
                resistor(vccIdx, gIdx, 2500);
            }
        }
        modelState.energized = energized;
        if (comPin && noPin && ncPin) {
            const comIdx = comPin.id;
            const noIdx = noPin.id;
            const ncIdx = ncPin.id;
            if (energized) {
                resistor(comIdx, noIdx, WIRE_RESISTANCE_OHMS);
                resistor(comIdx, ncIdx, OPEN_RESISTANCE_OHMS);
            }
            else {
                resistor(comIdx, ncIdx, WIRE_RESISTANCE_OHMS);
                resistor(comIdx, noIdx, OPEN_RESISTANCE_OHMS);
            }
        }
    },
    readout({ board, state: modelState }) {
        let result: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        const energized = Boolean(modelState.energized);
        result = {
            boardId: board.id,
            status: energized ? "active" : "idle",
            active: energized,
            currentMa: energized ? 71.4 : 2,
            detail: energized ? "COIL ON · NO" : "IDLE · NC",
        };
        return result;
    },
};
