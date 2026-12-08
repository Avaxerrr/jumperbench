import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
import { inferLedForwardVoltage } from "../propertyUtils.js";
const OPEN_RESISTANCE_OHMS = 1e8;
export const simulation: PartSimulationModel = {
    connections: board => board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [],
    stamp({ board, iteration, voltage, findPin, numberProp, stringProp, resistor, diode }) {
        if (board.pins.length < 2)
            return;
        const anodePin = findPin(/anode|^a$|\+|pos/i, 0)!;
        const cathodePin = board.pins.find((p) => p.ref !== anodePin.ref) ?? board.pins[1]!;
        const a = anodePin.id;
        const b = cathodePin.id;
        const color = stringProp("color", board.value ?? "red");
        const vf = numberProp("forwardVoltageV", inferLedForwardVoltage(color));
        const vDiff = voltage(a) - voltage(b);
        if (iteration > 0 && vDiff >= vf - 0.08) {
            diode(a, b, vf, 15);
        }
        else {
            resistor(a, b, OPEN_RESISTANCE_OHMS);
        }
    },
    readout({ board, voltage, driven: isDriven, findPin, numberProp, stringProp, alerts }) {
        let state: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        if (board.pins.length < 2)
            return state;
        const anodePin = findPin(/anode|^a$|\+|pos/i, 0)!;
        const cathodePin = board.pins.find((p) => p.ref !== anodePin.ref) ?? board.pins[1]!;
        const a = anodePin.id;
        const b = cathodePin.id;
        const driven = isDriven(a) && isDriven(b);
        const color = stringProp("color", board.value ?? "red");
        const vf = numberProp("forwardVoltageV", inferLedForwardVoltage(color));
        const maxMa = numberProp("maxCurrentMa", 20);
        const vDiff = driven ? (voltage(a) ?? 0) - (voltage(b) ?? 0) : 0;
        const currentMa = driven && vDiff >= vf - 0.08 ? Math.max(0, ((vDiff - vf) / 15) * 1000) : 0;
        if (driven && vDiff < -0.5) {
            state = {
                boardId: board.id,
                status: "reversed",
                active: false,
                brightness: 0,
                currentMa: 0,
                voltageV: Number(vDiff.toFixed(2)),
                detail: "REVERSED",
            };
        }
        else if (currentMa > maxMa * 1.5) {
            state = {
                boardId: board.id,
                status: "burnt",
                active: true,
                brightness: 1,
                currentMa: Number(currentMa.toFixed(1)),
                voltageV: Number(vDiff.toFixed(2)),
                detail: `BURNT! ${currentMa.toFixed(0)} mA`,
            };
            alerts.push({
                severity: "error",
                boardId: board.id,
                message: `${board.name} overdriven at ${currentMa.toFixed(0)} mA (max ${maxMa} mA) — add a current-limiting resistor!`,
            });
        }
        else if (currentMa > maxMa) {
            state = {
                boardId: board.id,
                status: "overcurrent",
                active: true,
                brightness: 1,
                currentMa: Number(currentMa.toFixed(1)),
                voltageV: Number(vDiff.toFixed(2)),
                detail: `HIGH ${currentMa.toFixed(1)} mA`,
            };
            alerts.push({
                severity: "warning",
                boardId: board.id,
                message: `${board.name} running hot at ${currentMa.toFixed(1)} mA (rated ${maxMa} mA).`,
            });
        }
        else if (currentMa >= 0.4) {
            const ratio = Math.min(1, currentMa / maxMa);
            state = {
                boardId: board.id,
                status: "lit",
                active: true,
                brightness: Math.max(0.2, Math.pow(ratio, 0.65)),
                currentMa: Number(currentMa.toFixed(1)),
                voltageV: Number(vDiff.toFixed(2)),
                detail: `${currentMa.toFixed(1)} mA`,
            };
        }
        else {
            state = {
                boardId: board.id,
                status: "idle",
                active: false,
                brightness: 0,
                currentMa: 0,
                voltageV: Number(vDiff.toFixed(2)),
                detail: "OFF",
            };
        }
        return state;
    },
};
