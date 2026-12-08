import type { SafetyIssue, SafetyRule } from "../../safety.js";
import { isPositivePower, resolvePinRailVoltage } from "../../safety/electrical.js";
import { resolveComponentProps } from "../properties.js";
import { formatOhms } from "../propertyUtils.js";
export const ledMissingResistorRule: SafetyRule = {
    id: "led-missing-resistor",
    evaluate(diagram) {
        const issues: SafetyIssue[] = [];
        for (const board of diagram.boards) {
            if (board.kind !== "led")
                continue;
            const attachedWires = diagram.wires.filter((w) => w.fromBoardId === board.id || w.toBoardId === board.id);
            if (attachedWires.length === 0)
                continue;
            let touchesResistor = false;
            let touchesDirectSource = false;
            const wireIds: string[] = [];
            for (const w of attachedWires) {
                const otherBoardId = w.fromBoardId === board.id ? w.toBoardId : w.fromBoardId;
                const otherPinRef = w.fromBoardId === board.id ? w.toRef : w.fromRef;
                const otherBoard = diagram.boardMap.get(otherBoardId)!;
                const otherPin = diagram.pinMap.get(otherPinRef)!;
                if (otherBoard.kind === "resistor" || otherBoard.kind === "potentiometer") {
                    touchesResistor = true;
                }
                if (isPositivePower(otherPin) ||
                    otherPin.role === "gpio" ||
                    otherPin.role === "pwm") {
                    touchesDirectSource = true;
                    wireIds.push(w.id);
                }
            }
            if (touchesDirectSource && !touchesResistor) {
                issues.push({
                    id: `led-no-resistor-${board.id}`,
                    ruleId: this.id,
                    severity: "warning",
                    title: `LED Missing Current-Limiting Resistor`,
                    message: `"${board.name}" connects directly to a power/GPIO pin without a series resistor. Add a 220Ω–330Ω resistor in series to protect the LED and MCU pin.`,
                    wireIds,
                    boardIds: [board.id],
                });
            }
        }
        return issues;
    },
};
export const ledCurrentCheckRule: SafetyRule = {
    id: "led-current-check",
    evaluate(diagram) {
        const issues: SafetyIssue[] = [];
        for (const led of diagram.boards) {
            if (led.kind !== "led")
                continue;
            const ledProps = resolveComponentProps(led);
            const vf = Number(ledProps.forwardVoltageV) || 2.0;
            const maxIfMa = Number(ledProps.maxCurrentMa) || 20;
            const ledWires = diagram.wires.filter((w) => w.fromBoardId === led.id || w.toBoardId === led.id);
            for (const w of ledWires) {
                const otherBoardId = w.fromBoardId === led.id ? w.toBoardId : w.fromBoardId;
                const resistor = diagram.boardMap.get(otherBoardId);
                if (!resistor || resistor.kind !== "resistor")
                    continue;
                const rOhms = Number(resolveComponentProps(resistor).resistanceOhms);
                if (!Number.isFinite(rOhms) || rOhms <= 0)
                    continue;
                // Look at the opposite side of the series resistor (and opposite side of the LED) for supply Vs
                let supplyV: number | null = null;
                const relatedWireIds = [w.id];
                const resistorWires = diagram.wires.filter((rw) => rw.id !== w.id &&
                    (rw.fromBoardId === resistor.id || rw.toBoardId === resistor.id));
                for (const rw of resistorWires) {
                    const srcBoardId = rw.fromBoardId === resistor.id ? rw.toBoardId : rw.fromBoardId;
                    const srcPinRef = rw.fromBoardId === resistor.id ? rw.toRef : rw.fromRef;
                    const srcBoard = diagram.boardMap.get(srcBoardId);
                    const srcPin = diagram.pinMap.get(srcPinRef);
                    if (!srcBoard || !srcPin || srcPin.role === "gnd")
                        continue;
                    const v = resolvePinRailVoltage(srcPin, srcBoard);
                    if (v !== null && v > 0) {
                        supplyV = supplyV === null ? v : Math.max(supplyV, v);
                        relatedWireIds.push(rw.id);
                    }
                }
                if (supplyV === null) {
                    // Resistor may be on the low (cathode) side; check LED's other wire for positive supply
                    for (const lw of ledWires) {
                        if (lw.id === w.id)
                            continue;
                        const srcBoardId = lw.fromBoardId === led.id ? lw.toBoardId : lw.fromBoardId;
                        const srcPinRef = lw.fromBoardId === led.id ? lw.toRef : lw.fromRef;
                        const srcBoard = diagram.boardMap.get(srcBoardId);
                        const srcPin = diagram.pinMap.get(srcPinRef);
                        if (!srcBoard || !srcPin || srcPin.role === "gnd")
                            continue;
                        const v = resolvePinRailVoltage(srcPin, srcBoard);
                        if (v !== null && v > 0) {
                            supplyV = supplyV === null ? v : Math.max(supplyV, v);
                            relatedWireIds.push(lw.id);
                        }
                    }
                }
                if (supplyV === null)
                    continue;
                if (supplyV <= vf) {
                    issues.push({
                        id: `led-undervolt-${led.id}-${resistor.id}`,
                        ruleId: this.id,
                        severity: "warning",
                        title: `Supply Voltage Too Low for ${led.name}`,
                        message: `"${led.name}" requires Vf ≈ ${vf}V, but the connected supply is ${supplyV}V — it may not light up.`,
                        wireIds: relatedWireIds,
                        boardIds: [led.id, resistor.id],
                    });
                    continue;
                }
                const currentMa = ((supplyV - vf) / rOhms) * 1000;
                if (currentMa > maxIfMa * 1.15) {
                    const safeR = Math.ceil((supplyV - vf) / (Math.min(maxIfMa, 15) / 1000));
                    issues.push({
                        id: `led-overcurrent-${led.id}-${resistor.id}`,
                        ruleId: this.id,
                        severity: "error",
                        title: `LED Over-Current (~${Math.round(currentMa)} mA)`,
                        message: `With ${supplyV}V supply, Vf = ${vf}V, and ${formatOhms(rOhms)}, "${led.name}" draws ~${currentMa.toFixed(1)} mA (exceeds ${maxIfMa} mA max). Increase "${resistor.name}" to ≥ ${formatOhms(safeR)}.`,
                        wireIds: relatedWireIds,
                        boardIds: [led.id, resistor.id],
                    });
                }
            }
        }
        return issues;
    },
};
