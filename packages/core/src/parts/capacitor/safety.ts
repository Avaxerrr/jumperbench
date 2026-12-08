import type { SafetyIssue, SafetyRule } from "../../safety.js";
import { resolvePinRailVoltage } from "../../safety/electrical.js";
import { resolveComponentProps } from "../properties.js";
export const capacitorOvervoltageRule: SafetyRule = {
    id: "capacitor-overvoltage",
    evaluate(diagram) {
        const issues: SafetyIssue[] = [];
        for (const cap of diagram.boards) {
            if (cap.kind !== "capacitor")
                continue;
            const capProps = resolveComponentProps(cap);
            const ratedV = Number(capProps.ratedVoltageV);
            if (!Number.isFinite(ratedV) || ratedV <= 0)
                continue;
            const capWires = diagram.wires.filter((w) => w.fromBoardId === cap.id || w.toBoardId === cap.id);
            for (const w of capWires) {
                const otherBoardId = w.fromBoardId === cap.id ? w.toBoardId : w.fromBoardId;
                const otherPinRef = w.fromBoardId === cap.id ? w.toRef : w.fromRef;
                const otherBoard = diagram.boardMap.get(otherBoardId);
                const otherPin = diagram.pinMap.get(otherPinRef);
                if (!otherBoard || !otherPin || otherPin.role === "gnd")
                    continue;
                const railV = resolvePinRailVoltage(otherPin, otherBoard);
                if (railV === null || railV <= 0)
                    continue;
                if (railV > ratedV) {
                    issues.push({
                        id: `cap-overvolt-${cap.id}-${w.id}`,
                        ruleId: this.id,
                        severity: "error",
                        title: `Capacitor Over-Voltage (${railV}V > ${ratedV}V)`,
                        message: `"${cap.name}" is rated for ${ratedV}V max, but connected to a ${railV}V rail (${otherPin.ref}). Use a capacitor rated ≥ ${Math.ceil(railV * 1.5)}V to avoid rupture.`,
                        wireIds: [w.id],
                        boardIds: [cap.id, otherBoard.id],
                    });
                }
                else if (cap.polarized && railV > ratedV * 0.85) {
                    issues.push({
                        id: `cap-margin-${cap.id}-${w.id}`,
                        ruleId: this.id,
                        severity: "warning",
                        title: `Tight Capacitor Voltage Margin`,
                        message: `"${cap.name}" (${ratedV}V rating) is operating near its limit on a ${railV}V rail. Standard practice is ≥1.5ז2× rail voltage.`,
                        wireIds: [w.id],
                        boardIds: [cap.id, otherBoard.id],
                    });
                }
            }
        }
        return issues;
    },
};
