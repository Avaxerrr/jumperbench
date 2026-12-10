import type { PartSimulationModel } from "../types.js";
import { moduleRelayRuntime,moduleRelayTarget,moduleRelayEnergized } from "./deviceSoftwareModels.js";
import type { SimulatedBoardState } from "../../simulate.js";
const WIRE_RESISTANCE_OHMS = 0.1, OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    runtime: moduleRelayRuntime,
    connections: board => [["VCC", "GND"], ["COM", "NO"], ["COM", "NC"]].filter(pair => pair.every(id => board.pins.some(p => p.id.toUpperCase() === id))) as [
        string,
        string
    ][],
    stamp({ board, input, voltage, findPin, resistor, state: modelState }) {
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
            const vSup = voltage(vccIdx) - voltage(gIdx);
            if (moduleRelayTarget(board,voltage)) {
                energized = true;
                // SRD-05VDC coil ~70 Ohms (~71 mA at 5V)
                resistor(vccIdx, gIdx, 70);
            }
            else if (vSup >= 3.8) {
                // Idle indicator/optocoupler draw (~2 mA)
                resistor(vccIdx, gIdx, 2500);
            }
        }
        modelState.coilCurrentMa = vccPin && gndPin ? Math.max(0, voltage(vccPin.id)-voltage(gndPin.id)) / (energized ? 70 : 2500) * 1000 : 0;
        if (vccPin && gndPin && voltage(vccPin.id)-voltage(gndPin.id) < 3.8) modelState.coilCurrentMa = 0;
        energized = moduleRelayEnergized(board,input,voltage);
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
            currentMa: Number(modelState.coilCurrentMa) || 0,
            detail: energized ? "COIL ON · NO" : "IDLE · NC",
        };
        return result;
    },
};
