import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
export const simulation: PartSimulationModel = {
    connections: board => { const g = board.pins.find(p => p.role === "gnd"); return g ? board.pins.filter(p => /^(12v|5v|vs|out1|out2|out3|out4)$/i.test(p.id)).map(p => [g.id, p.id] as const) : []; },
    stamp({ voltage, findPin, resistor, source, state: modelState }) {
        const v12Pin = findPin(/^12v$|^vs$/i);
        const v5Pin = findPin(/^5v$/i);
        const gndPin = findPin(/^gnd$|^neg$|^-$|vss/i);
        const in1 = findPin(/^in1$/i);
        const in2 = findPin(/^in2$/i);
        const in3 = findPin(/^in3$/i);
        const in4 = findPin(/^in4$/i);
        const out1 = findPin(/^out1$/i);
        const out2 = findPin(/^out2$/i);
        const out3 = findPin(/^out3$/i);
        const out4 = findPin(/^out4$/i);
        let m1: "FWD" | "REV" | "BRAKE" | "OFF" = "OFF";
        let m2: "FWD" | "REV" | "BRAKE" | "OFF" = "OFF";
        let vMotor = 0;
        if (gndPin) {
            const gIdx = gndPin.id;
            const v12 = v12Pin ? voltage(v12Pin.id) - voltage(gIdx) : 0;
            const v5 = v5Pin ? voltage(v5Pin.id) - voltage(gIdx) : 0;
            vMotor = v12 >= 4.5 ? v12 : v5 >= 4.5 ? v5 : 0;
            if (vMotor >= 4.5) {
                // Quiescent logic current (~36 mA)
                const supPin = v12 >= 4.5 ? v12Pin! : v5Pin!;
                const supIdx = supPin.id;
                resistor(supIdx, gIdx, Math.max(50, vMotor / 0.036));
                const vDrive = Math.max(1.5, vMotor - 1.4); // Real L298N Darlington drop
                if (in1 && in2 && out1 && out2) {
                    const vIn1 = voltage(in1.id) - voltage(gIdx);
                    const vIn2 = voltage(in2.id) - voltage(gIdx);
                    const o1 = out1.id;
                    const o2 = out2.id;
                    if (vIn1 >= 2.0 && vIn2 < 1.0) {
                        m1 = "FWD";
                        source(o1, gIdx, vDrive, 1.5, { primary: false });
                        source(o2, gIdx, 0, 1.5, { primary: false });
                    }
                    else if (vIn2 >= 2.0 && vIn1 < 1.0) {
                        m1 = "REV";
                        source(o2, gIdx, vDrive, 1.5, { primary: false });
                        source(o1, gIdx, 0, 1.5, { primary: false });
                    }
                    else if (vIn1 >= 2.0 && vIn2 >= 2.0) {
                        m1 = "BRAKE";
                        source(o1, gIdx, 0, 1.5, { primary: false });
                        source(o2, gIdx, 0, 1.5, { primary: false });
                    }
                }
                if (in3 && in4 && out3 && out4) {
                    const vIn3 = voltage(in3.id) - voltage(gIdx);
                    const vIn4 = voltage(in4.id) - voltage(gIdx);
                    const o3 = out3.id;
                    const o4 = out4.id;
                    if (vIn3 >= 2.0 && vIn4 < 1.0) {
                        m2 = "FWD";
                        source(o3, gIdx, vDrive, 1.5, { primary: false });
                        source(o4, gIdx, 0, 1.5, { primary: false });
                    }
                    else if (vIn4 >= 2.0 && vIn3 < 1.0) {
                        m2 = "REV";
                        source(o4, gIdx, vDrive, 1.5, { primary: false });
                        source(o3, gIdx, 0, 1.5, { primary: false });
                    }
                    else if (vIn3 >= 2.0 && vIn4 >= 2.0) {
                        m2 = "BRAKE";
                    }
                }
            }
        }
        Object.assign(modelState, { m1, m2, vMotor });
    },
    readout({ board, state: modelState }) {
        let result: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        const st = modelState as {
            m1: string;
            m2: string;
            vMotor: number;
        };
        const powered = Boolean(st && st.vMotor >= 4.5);
        const active = Boolean(st && (st.m1 === "FWD" || st.m1 === "REV" || st.m2 === "FWD" || st.m2 === "REV"));
        const parts: string[] = [];
        if (st && st.m1 !== "OFF")
            parts.push(`M1 ${st.m1}`);
        if (st && st.m2 !== "OFF")
            parts.push(`M2 ${st.m2}`);
        result = {
            boardId: board.id,
            status: active ? "active" : powered ? "powered" : "idle",
            active: powered,
            voltageV: st ? Number(st.vMotor.toFixed(1)) : 0,
            detail: parts.length > 0 ? parts.join(" · ") : powered ? `${st!.vMotor.toFixed(1)}V READY` : "OFF",
        };
        return result;
    },
};
