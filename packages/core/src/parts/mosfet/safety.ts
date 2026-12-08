import type { SafetyIssue, SafetyRule } from "../../safety.js";
import { resolvePinRailVoltage } from "../../safety/electrical.js";
import { resolveComponentProps } from "../properties.js";
export const mosfetGateThresholdRule: SafetyRule = {
    id: "mosfet-gate-threshold",
    evaluate(diagram) {
        const issues: SafetyIssue[] = [];
        for (const mosfet of diagram.boards) {
            if (mosfet.kind !== "mosfet")
                continue;
            const props = resolveComponentProps(mosfet);
            const vgsTh = Number(props.vgsThresholdV);
            if (!Number.isFinite(vgsTh) || vgsTh <= 0)
                continue;
            const gateWires = diagram.wires.filter((w) => {
                if (w.fromBoardId === mosfet.id) {
                    const p = diagram.pinMap.get(w.fromRef);
                    return Boolean(p && (/^G$/i.test(p.id) || /gate/i.test(p.label)));
                }
                if (w.toBoardId === mosfet.id) {
                    const p = diagram.pinMap.get(w.toRef);
                    return Boolean(p && (/^G$/i.test(p.id) || /gate/i.test(p.label)));
                }
                return false;
            });
            for (const w of gateWires) {
                const otherBoardId = w.fromBoardId === mosfet.id ? w.toBoardId : w.fromBoardId;
                const otherPinRef = w.fromBoardId === mosfet.id ? w.toRef : w.fromRef;
                let driverBoard = diagram.boardMap.get(otherBoardId);
                let driverPin = diagram.pinMap.get(otherPinRef);
                const wireIds = [w.id];
                // Allow 1 series gate resistor between MCU GPIO and MOSFET Gate
                if (driverBoard?.kind === "resistor") {
                    const nextWire = diagram.wires.find((rw) => rw.id !== w.id &&
                        (rw.fromBoardId === driverBoard!.id || rw.toBoardId === driverBoard!.id));
                    if (nextWire) {
                        const nextBoardId = nextWire.fromBoardId === driverBoard.id ? nextWire.toBoardId : nextWire.fromBoardId;
                        const nextPinRef = nextWire.fromBoardId === driverBoard.id ? nextWire.toRef : nextWire.fromRef;
                        const nextPin = diagram.pinMap.get(nextPinRef);
                        if (nextPin && nextPin.role !== "gnd") {
                            driverBoard = diagram.boardMap.get(nextBoardId);
                            driverPin = nextPin;
                            wireIds.push(nextWire.id);
                        }
                    }
                }
                if (!driverBoard || !driverPin || driverBoard.kind !== "mcu")
                    continue;
                if (driverPin.role === "gnd")
                    continue;
                const logicV = resolvePinRailVoltage(driverPin, driverBoard);
                if (logicV === null || logicV <= 0)
                    continue;
                // A MOSFET needs Vgs meaningfully above Vgs(th) to saturate cleanly (at least ~0.8V headroom)
                if (logicV < vgsTh + 0.8) {
                    issues.push({
                        id: `mosfet-vgs-${mosfet.id}-${driverBoard.id}`,
                        ruleId: this.id,
                        severity: "warning",
                        title: `MOSFET Vgs(th) (${vgsTh}V) High for ${logicV}V Logic`,
                        message: `"${mosfet.name}" has Vgs(th) = ${vgsTh}V, which may only partially turn on and overheat when driven by ${logicV}V logic from "${driverBoard.name}". Use a logic-level MOSFET (Vgs(th) ≤ 2.0V like IRLZ44N / AO3400) or a gate driver.`,
                        wireIds,
                        boardIds: [mosfet.id, driverBoard.id],
                    });
                }
            }
        }
        return issues;
    },
};
