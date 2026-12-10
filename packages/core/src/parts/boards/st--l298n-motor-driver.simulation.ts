import type { PartSimulationModel } from "../types.js";
import type { SimulatedBoardState } from "../../simulate.js";
export const simulation: PartSimulationModel = {
    connections: board => { const g = board.pins.find(p => p.role === "gnd"); return g ? board.pins.filter(p => /^(12v|5v|vs|out1|out2|out3|out4)$/i.test(p.id)).map(p => [g.id, p.id] as const) : []; },
    stamp({ board, voltage, findPin, resistor, source, current, numberProp, terminalConnected, state: modelState }) {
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
        let motorInputA = 0;
        let reverseOutput = false;
        const highOutputs = new Set<string>();
        const parameter=(key:string,fallback:number,min:number,max=1e6)=>{const n=numberProp?.(key,fallback)??fallback;if(!Number.isFinite(n)||n<min||n>max)throw new Error(`Invalid L298 parameter ${key}.`);return n;};
        const leg=parameter("legResistanceOhms",1.5,.001),drop=parameter("bridgeOffsetV",1.4,0),idle=parameter("idleCurrentMa",36,0)/1000;
        const enabled=(pin:string)=>terminalConnected?.(pin) ? voltage(pin)-(gndPin?voltage(gndPin.id):0)>=2.3 : board.props?.[`${pin.toLowerCase()}Jumper`]!==false&&board.props?.[`${pin.toLowerCase()}Jumper`]!=="false";
        if (gndPin) {
            const gIdx = gndPin.id;
            const v12 = v12Pin ? voltage(v12Pin.id) - voltage(gIdx) : 0;
            const v5 = v5Pin ? voltage(v5Pin.id) - voltage(gIdx) : 0;
            vMotor = v12 >= 4.5 ? v12 : v5 >= 4.5 ? v5 : 0;
            if (vMotor >= 4.5) {
                // Quiescent logic current (~36 mA)
                const supPin = v12 >= 4.5 ? v12Pin! : v5Pin!;
                const supIdx = supPin.id;
                if(idle>0) resistor(supIdx,gIdx,Math.max(.001,vMotor/idle));
                // Configured DC Darlington-drop approximation, not a measured
                // saturation curve or a switching/inductive motor model.
                const vDrive = Math.max(0, vMotor - drop);
                const high = (pinId: string) => {
                    const key = `high-setpoint:${pinId}`, previous = modelState[key];
                    // The last Thevenin setpoint and settled output voltage give
                    // its actual branch current. Newly enabled outputs must settle
                    // once before counting current, otherwise Vset/R invents inrush.
                    if (typeof previous === "number" && modelState[`high-supply:${pinId}`] === supIdx) {
                        const amps = (previous - (voltage(pinId) - voltage(gIdx))) / leg;
                        motorInputA += Math.max(0, amps);
                        reverseOutput ||= amps < -0.00005;
                    }
                    highOutputs.add(pinId);
                    modelState[key] = vDrive;
                    modelState[`high-supply:${pinId}`] = supIdx;
                    source(pinId, gIdx, vDrive, leg, { primary: false });
                };
                if (in1 && in2 && out1 && out2 && enabled("ENA")) {
                    const vIn1 = voltage(in1.id) - voltage(gIdx);
                    const vIn2 = voltage(in2.id) - voltage(gIdx);
                    const o1 = out1.id;
                    const o2 = out2.id;
                    if (vIn1 >= 2.3 && vIn2 <= 1.5) {
                        m1 = "FWD";
                        high(o1);
                        source(o2, gIdx, 0, leg, { primary: false });
                    }
                    else if (vIn2 >= 2.3 && vIn1 <= 1.5) {
                        m1 = "REV";
                        high(o2);
                        source(o1, gIdx, 0, leg, { primary: false });
                    }
                    else if (vIn1 >= 2.3 && vIn2 >= 2.3) {
                        m1 = "BRAKE"; high(o1); high(o2);
                    }
                    else if (vIn1 <= 1.5 && vIn2 <= 1.5) {
                        m1 = "BRAKE"; source(o1,gIdx,0,leg,{primary:false}); source(o2,gIdx,0,leg,{primary:false});
                    }
                }
                if (in3 && in4 && out3 && out4 && enabled("ENB")) {
                    const vIn3 = voltage(in3.id) - voltage(gIdx);
                    const vIn4 = voltage(in4.id) - voltage(gIdx);
                    const o3 = out3.id;
                    const o4 = out4.id;
                    if (vIn3 >= 2.3 && vIn4 <= 1.5) {
                        m2 = "FWD";
                        high(o3);
                        source(o4, gIdx, 0, leg, { primary: false });
                    }
                    else if (vIn4 >= 2.3 && vIn3 <= 1.5) {
                        m2 = "REV";
                        high(o4);
                        source(o3, gIdx, 0, leg, { primary: false });
                    }
                    else if (vIn3 >= 2.3 && vIn4 >= 2.3) {
                        m2 = "BRAKE"; high(o3); high(o4);
                    }
                    else if (vIn3 <= 1.5 && vIn4 <= 1.5) {
                        m2 = "BRAKE"; source(o3,gIdx,0,leg,{primary:false}); source(o4,gIdx,0,leg,{primary:false});
                    }
                }
                // A linear bridge passes load current from the selected motor
                // supply. Conversion-efficiency scaling would create/lose energy;
                // Vs minus output power is the modeled Darlington/resistive loss.
                if (motorInputA > 0) current(supIdx, gIdx, motorInputA);
            }
        }
        for (const pin of [out1, out2, out3, out4]) if (pin && !highOutputs.has(pin.id)) {
            delete modelState[`high-setpoint:${pin.id}`];
            delete modelState[`high-supply:${pin.id}`];
        }
        Object.assign(modelState, { m1, m2, vMotor, motorInputA, reverseOutput, idleMa:vMotor>=4.5?idle*1000:0 });
    },
    readout({ board, state: modelState, alerts }) {
        let result: SimulatedBoardState = { boardId: board.id, status: "idle", active: false };
        const st = modelState as {
            m1: string;
            m2: string;
            vMotor: number;
        };
        const powered = Boolean(st && st.vMotor >= 4.5);
        const active = Boolean(st && (st.m1 === "FWD" || st.m1 === "REV" || st.m2 === "FWD" || st.m2 === "REV"));
        if (modelState.reverseOutput === true) alerts.push({ severity: "warning", code: "profile-backfeed", boardId: board.id,
            message: `${board.name}: reverse current into an active high-side output is outside this DC bridge model. Regenerative energy return, inductive transients and protection are not simulated.` });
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
            currentMa: (Number(modelState.motorInputA)||0)*1000+(Number(modelState.idleMa)||0),
            detail: parts.length > 0 ? parts.join(" · ") : powered ? `${st!.vMotor.toFixed(1)}V READY` : "OFF",
        };
        return result;
    },
};
