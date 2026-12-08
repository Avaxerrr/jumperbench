import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
export const simulation: PartSimulationModel = {
    connections: () => [],
    stamp({}) {
        // Capacitors are open circuits in the steady-state DC model.
    },
    readout({ board, voltage, driven: isDriven, numberProp, stringProp, alerts }) {
        let state: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        if (board.pins.length < 2)
            return state;
        const a = board.pins[0]!.id;
        const b = board.pins[1]!.id;
        const driven = isDriven(a) && isDriven(b);
        const vDiff = driven ? (voltage(a) ?? 0) - (voltage(b) ?? 0) : 0;
        const ratedV = numberProp("ratedVoltageV", 16);
        const capType = stringProp("capType", "electrolytic");
        if (driven && Math.abs(vDiff) > ratedV) {
            state = {
                boardId: board.id,
                status: "overvoltage",
                active: true,
                voltageV: Number(vDiff.toFixed(2)),
                detail: `OVERVOLT ${Math.abs(vDiff).toFixed(1)}V`,
            };
            alerts.push({
                severity: "error",
                boardId: board.id,
                message: `${board.name} has ${Math.abs(vDiff).toFixed(1)}V across it (rated ${ratedV}V)!`,
            });
        }
        else if (driven && capType === "electrolytic" && vDiff < -0.5) {
            state = {
                boardId: board.id,
                status: "reversed",
                active: true,
                voltageV: Number(vDiff.toFixed(2)),
                detail: "REVERSED!",
            };
            alerts.push({
                severity: "error",
                boardId: board.id,
                message: `${board.name} electrolytic capacitor is reverse-biased (${vDiff.toFixed(1)}V)!`,
            });
        }
        else {
            state = {
                boardId: board.id,
                status: driven && Math.abs(vDiff) > 0.1 ? "powered" : "idle",
                active: driven && Math.abs(vDiff) > 0.1,
                voltageV: Number(vDiff.toFixed(2)),
                detail: driven ? `${Math.abs(vDiff).toFixed(2)}V` : undefined,
            };
        }
        return state;
    },
};
