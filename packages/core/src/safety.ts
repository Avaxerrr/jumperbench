import { getPsuChannel, isBenchPsu, PSU_CHANNELS } from "./powerSupply.js";
import type { NormalizedBoard, NormalizedDiagram, NormalizedPin, NormalizedWire } from "./schema.js";
import { isPowerRole } from "./schema.js";
import { formatOhms, resolveComponentProps } from "./componentSpecs.js";
import { lookupPinProfile } from "./boardProfiles.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";

export type SafetySeverity = "error" | "warning" | "info";

export interface SafetyIssue {
  id: string;
  ruleId: string;
  severity: SafetySeverity;
  title: string;
  message: string;
  wireIds: string[];
  boardIds: string[];
}

export interface SafetyRule {
  id: string;
  evaluate(diagram: NormalizedDiagram): SafetyIssue[];
}

function isPositivePower(pin: NormalizedPin): boolean {
  return (
    pin.role === "power_5v" ||
    pin.role === "power_3v3" ||
    pin.role === "power_vin" ||
    pin.role === "power_vcc"
  );
}

function effectiveVoltage(pin: NormalizedPin, board: NormalizedBoard) {
  return pin.voltage ?? board.voltage;
}

function hasLevelShifterNote(wire: NormalizedWire): boolean {
  const text = `${wire.note ?? ""} ${wire.label ?? ""}`.toLowerCase();
  return /(level\s*shift|voltage\s*divid|resistor|5v\s*tolerant|bi-?directional)/i.test(text);
}

/** Rule 1: Direct short circuit between positive power rail and GND. */
const directPowerShortRule: SafetyRule = {
  id: "direct-power-short",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      if (
        (isPositivePower(from) && to.role === "gnd") ||
        (isPositivePower(to) && from.role === "gnd")
      ) {
        issues.push({
          id: `short-${wire.id}`,
          ruleId: this.id,
          severity: "error",
          title: "Direct Power-to-GND Short",
          message: `Wire "${wire.fromRef} → ${wire.toRef}" connects a power rail (${from.label}) directly to ground (${to.label}). Remove this wire before applying power.`,
          wireIds: [wire.id],
          boardIds: [wire.fromBoardId, wire.toBoardId],
        });
      }
    }
    return issues;
  },
};

/** Rule 2: 5V rail tied directly to 3.3V rail or 3.3V-max board/pin. */
const overvoltageMismatchRule: SafetyRule = {
  id: "overvoltage-mismatch",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const wire of diagram.wires) {
      if (hasLevelShifterNote(wire)) continue;
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      const fromBoard = diagram.boardMap.get(wire.fromBoardId)!;
      const toBoard = diagram.boardMap.get(wire.toBoardId)!;

      // Direct 5V <-> 3V3 power rail conflict
      if (
        (from.role === "power_5v" && to.role === "power_3v3") ||
        (to.role === "power_5v" && from.role === "power_3v3")
      ) {
        issues.push({
          id: `rail-conflict-${wire.id}`,
          ruleId: this.id,
          severity: "error",
          title: "5V → 3.3V Power Conflict",
          message: `Wire "${wire.fromRef} → ${wire.toRef}" connects a 5V rail directly to a 3.3V rail. This can permanently damage 3.3V regulators and chips.`,
          wireIds: [wire.id],
          boardIds: [wire.fromBoardId, wire.toBoardId],
        });
        continue;
      }

      // 5V power pin feeding a strictly 3.3V-max board's VCC/power pin
      const checkPair = (srcPin: NormalizedPin, dstPin: NormalizedPin, dstBoard: NormalizedBoard) => {
        if (srcPin.role === "power_5v" && isPositivePower(dstPin) && dstPin.role !== "power_vin") {
          const dstRange = effectiveVoltage(dstPin, dstBoard);
          if (dstRange && dstRange.max <= 3.6) {
            issues.push({
              id: `overvolt-pwr-${wire.id}`,
              ruleId: this.id,
              severity: "error",
              title: "5V Supply Connected to 3.3V Board",
              message: `Wire "${wire.fromRef} → ${wire.toRef}" feeds 5V into "${dstBoard.name}" (rated ${dstRange.raw}). Use a 3.3V rail or confirm onboard regulation.`,
              wireIds: [wire.id],
              boardIds: [wire.fromBoardId, wire.toBoardId],
            });
            return true;
          }
        }
        return false;
      };

      if (checkPair(from, to, toBoard) || checkPair(to, from, fromBoard)) {
        continue;
      }

      // Logic level mismatch: 5V-only board signal wired directly to 3.3V-only board signal
      if (!isPowerRole(from.role) && !isPowerRole(to.role)) {
        const vA = effectiveVoltage(from, fromBoard);
        const vB = effectiveVoltage(to, toBoard);
        if (vA && vB) {
          const highToLow =
            (vA.min >= 4.5 && vB.max <= 3.6) || (vB.min >= 4.5 && vA.max <= 3.6);
          if (highToLow) {
            issues.push({
              id: `logic-level-${wire.id}`,
              ruleId: this.id,
              severity: "warning",
              title: "5V / 3.3V Logic Level Mismatch",
              message: `Signal "${wire.fromRef} → ${wire.toRef}" links ${fromBoard.name} (${vA.raw}) and ${toBoard.name} (${vB.raw}). Verify 5V tolerance or add a level shifter / voltage divider.`,
              wireIds: [wire.id],
              boardIds: [wire.fromBoardId, wire.toBoardId],
            });
          }
        }
      }
    }
    return issues;
  },
};

/** Rule 3: UART TX->TX or RX->RX instead of crossover TX->RX. */
const uartCrossoverRule: SafetyRule = {
  id: "uart-crossover",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      if (
        (from.role === "uart_tx" && to.role === "uart_tx") ||
        (from.role === "uart_rx" && to.role === "uart_rx")
      ) {
        issues.push({
          id: `uart-same-${wire.id}`,
          ruleId: this.id,
          severity: "warning",
          title: "UART TX/RX Usually Crosses Over",
          message: `Wire "${wire.fromRef} → ${wire.toRef}" connects ${from.label} to ${to.label}. Standard UART connects TX → RX and RX → TX (unless silkscreen is already swapped).`,
          wireIds: [wire.id],
          boardIds: [wire.fromBoardId, wire.toBoardId],
        });
      }
    }
    return issues;
  },
};

/** Rule 4: I2C SDA wired to SCL. */
const i2cSwapRule: SafetyRule = {
  id: "i2c-swap",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      if (
        (from.role === "i2c_sda" && to.role === "i2c_scl") ||
        (from.role === "i2c_scl" && to.role === "i2c_sda")
      ) {
        issues.push({
          id: `i2c-swap-${wire.id}`,
          ruleId: this.id,
          severity: "warning",
          title: "Possible I2C SDA/SCL Swap",
          message: `Wire "${wire.fromRef} → ${wire.toRef}" connects SDA to SCL. I2C buses should wire SDA → SDA and SCL → SCL.`,
          wireIds: [wire.id],
          boardIds: [wire.fromBoardId, wire.toBoardId],
        });
      }
    }
    return issues;
  },
};

/** Rule 5: Missing common GND path between boards sharing signal wires. */
const missingCommonGroundRule: SafetyRule = {
  id: "missing-common-ground",
  evaluate(diagram) {
    // Build undirected GND connectivity graph across boards
    const gndAdj = new Map<string, Set<string>>();
    const addGndEdge = (a: string, b: string) => {
      if (!gndAdj.has(a)) gndAdj.set(a, new Set());
      if (!gndAdj.has(b)) gndAdj.set(b, new Set());
      gndAdj.get(a)!.add(b);
      gndAdj.get(b)!.add(a);
    };

    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      if ((from.role === "gnd" && to.role === "gnd") || (from.role === to.role && (from.role === "usb_power" || from.role === "barrel_power"))) {
        addGndEdge(wire.fromBoardId, wire.toBoardId);
      }
    }

    const areGndConnected = (start: string, target: string): boolean => {
      if (start === target) return true;
      const visited = new Set<string>([start]);
      const queue = [start];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const next of gndAdj.get(curr) ?? []) {
          if (next === target) return true;
          if (!visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        }
      }
      return false;
    };

    const reportedPairs = new Set<string>();
    const issues: SafetyIssue[] = [];

    for (const wire of diagram.wires) {
      if (wire.fromBoardId === wire.toBoardId) continue;
      if (wire.isPower) continue;

      const boardA = diagram.boardMap.get(wire.fromBoardId)!;
      const boardB = diagram.boardMap.get(wire.toBoardId)!;
      const aHasGnd = boardA.pins.some((p) => p.role === "gnd");
      const bHasGnd = boardB.pins.some((p) => p.role === "gnd");
      if (!aHasGnd || !bHasGnd) continue;

      const pairKey = [boardA.id, boardB.id].sort().join("::");
      if (reportedPairs.has(pairKey)) continue;

      if (!areGndConnected(boardA.id, boardB.id)) {
        reportedPairs.add(pairKey);
        issues.push({
          id: `missing-gnd-${pairKey}`,
          ruleId: this.id,
          severity: "warning",
          title: "Missing Common Ground (GND)",
          message: `"${boardA.name}" and "${boardB.name}" exchange signals without a shared GND connection. Tie their GND pins together for reliable signals.`,
          wireIds: [wire.id],
          boardIds: [boardA.id, boardB.id],
        });
      }
    }

    return issues;
  },
};

/** Rule 6: Wire connected to a pin explicitly marked unused. */
const wiredUnusedPinRule: SafetyRule = {
  id: "wired-unused-pin",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      if (from.unused || to.unused) {
        const badPin = from.unused ? from : to;
        issues.push({
          id: `unused-pin-${wire.id}`,
          ruleId: this.id,
          severity: "warning",
          title: "Wire Connected to Unused Pin",
          message: `Wire "${wire.fromRef} → ${wire.toRef}" attaches to "${badPin.ref}", which is marked unused.${badPin.note ? ` Note: ${badPin.note}` : ""}`,
          wireIds: [wire.id],
          boardIds: [wire.fromBoardId, wire.toBoardId],
        });
      }
    }
    return issues;
  },
};

/** Rule 7: Polarized 2-pin parts (LED, diode, electrolytic capacitor) wired backward. */
const reversePolarityRule: SafetyRule = {
  id: "reverse-polarity",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];

    const isAnodePin = (pin: NormalizedPin) =>
      /^(A|POS|\+|ANODE|\+\s*\(A\))$/i.test(pin.id) || /\+|ANODE/i.test(pin.label);
    const isCathodePin = (pin: NormalizedPin) =>
      /^(K|NEG|-|CATHODE|-\s*\(K\))$/i.test(pin.id) || /(^|\s)-|CATHODE/i.test(pin.label);

    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      const fromBoard = diagram.boardMap.get(wire.fromBoardId)!;
      const toBoard = diagram.boardMap.get(wire.toBoardId)!;

      const check = (partBoard: NormalizedBoard, partPin: NormalizedPin, otherPin: NormalizedPin) => {
        if (!partBoard.polarized) return;
        if (
          partBoard.kind !== "led" &&
          partBoard.kind !== "capacitor" &&
          partBoard.kind !== "diode"
        ) {
          return;
        }
        // Flyback diode intentionally has Cathode -> +V and Anode -> GND/collector, so only flag LED & polarized cap strictly
        if (partBoard.kind === "diode") return;

        if (isAnodePin(partPin) && otherPin.role === "gnd") {
          issues.push({
            id: `rev-pol-anode-${wire.id}`,
            ruleId: this.id,
            severity: "error",
            title: `Reversed Polarity on ${partBoard.name}`,
            message: `Positive/Anode pin "${partPin.ref}" is wired directly to GND ("${otherPin.ref}"). Swap the + and - legs.`,
            wireIds: [wire.id],
            boardIds: [partBoard.id, otherPin.boardId],
          });
        } else if (isCathodePin(partPin) && isPositivePower(otherPin)) {
          issues.push({
            id: `rev-pol-cathode-${wire.id}`,
            ruleId: this.id,
            severity: "error",
            title: `Reversed Polarity on ${partBoard.name}`,
            message: `Negative/Cathode pin "${partPin.ref}" is wired directly to positive power ("${otherPin.ref}"). Swap the + and - legs.`,
            wireIds: [wire.id],
            boardIds: [partBoard.id, otherPin.boardId],
          });
        }
      };

      check(fromBoard, from, to);
      check(toBoard, to, from);
    }

    return issues;
  },
};

/** Rule 8: LED connected directly to power or GPIO without a current-limiting resistor in series. */
const ledMissingResistorRule: SafetyRule = {
  id: "led-missing-resistor",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];

    for (const board of diagram.boards) {
      if (board.kind !== "led") continue;

      const attachedWires = diagram.wires.filter(
        (w) => w.fromBoardId === board.id || w.toBoardId === board.id,
      );
      if (attachedWires.length === 0) continue;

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
        if (
          isPositivePower(otherPin) ||
          otherPin.role === "gpio" ||
          otherPin.role === "pwm"
        ) {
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

function resolvePinRailVoltage(pin: NormalizedPin, board: NormalizedBoard): number | null {
  if (pin.role === "gnd") return 0;
  const channel = getPsuChannel(board, pin.id);
  if (channel) return channel.voltageV;
  // Prioritize explicit typed output voltage on power sources over default pin role
  if (board.kind === "battery") {
    const v = Number(resolveComponentProps(board).nominalVoltageV);
    if (Number.isFinite(v) && v > 0) return v;
  }
  if (board.kind === "psu" || board.kind === "regulator") {
    const v = Number(resolveComponentProps(board).outputVoltageV);
    if (Number.isFinite(v) && v > 0) return v;
  }
  if (pin.role === "power_5v") return 5.0;
  if (pin.role === "power_3v3") return 3.3;
  const range = effectiveVoltage(pin, board);
  if (range) return range.max;
  return null;
}

/** Rule 9: Real Ohm's-law LED current check: I = (Vs - Vf) / R using typed props. */
const ledCurrentCheckRule: SafetyRule = {
  id: "led-current-check",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];

    for (const led of diagram.boards) {
      if (led.kind !== "led") continue;
      const ledProps = resolveComponentProps(led);
      const vf = Number(ledProps.forwardVoltageV) || 2.0;
      const maxIfMa = Number(ledProps.maxCurrentMa) || 20;

      const ledWires = diagram.wires.filter(
        (w) => w.fromBoardId === led.id || w.toBoardId === led.id,
      );

      for (const w of ledWires) {
        const otherBoardId = w.fromBoardId === led.id ? w.toBoardId : w.fromBoardId;
        const resistor = diagram.boardMap.get(otherBoardId);
        if (!resistor || resistor.kind !== "resistor") continue;

        const rOhms = Number(resolveComponentProps(resistor).resistanceOhms);
        if (!Number.isFinite(rOhms) || rOhms <= 0) continue;

        // Look at the opposite side of the series resistor (and opposite side of the LED) for supply Vs
        let supplyV: number | null = null;
        const relatedWireIds = [w.id];
        const resistorWires = diagram.wires.filter(
          (rw) =>
            rw.id !== w.id &&
            (rw.fromBoardId === resistor.id || rw.toBoardId === resistor.id),
        );
        for (const rw of resistorWires) {
          const srcBoardId = rw.fromBoardId === resistor.id ? rw.toBoardId : rw.fromBoardId;
          const srcPinRef = rw.fromBoardId === resistor.id ? rw.toRef : rw.fromRef;
          const srcBoard = diagram.boardMap.get(srcBoardId);
          const srcPin = diagram.pinMap.get(srcPinRef);
          if (!srcBoard || !srcPin || srcPin.role === "gnd") continue;
          const v = resolvePinRailVoltage(srcPin, srcBoard);
          if (v !== null && v > 0) {
            supplyV = supplyV === null ? v : Math.max(supplyV, v);
            relatedWireIds.push(rw.id);
          }
        }

        if (supplyV === null) {
          // Resistor may be on the low (cathode) side; check LED's other wire for positive supply
          for (const lw of ledWires) {
            if (lw.id === w.id) continue;
            const srcBoardId = lw.fromBoardId === led.id ? lw.toBoardId : lw.fromBoardId;
            const srcPinRef = lw.fromBoardId === led.id ? lw.toRef : lw.fromRef;
            const srcBoard = diagram.boardMap.get(srcBoardId);
            const srcPin = diagram.pinMap.get(srcPinRef);
            if (!srcBoard || !srcPin || srcPin.role === "gnd") continue;
            const v = resolvePinRailVoltage(srcPin, srcBoard);
            if (v !== null && v > 0) {
              supplyV = supplyV === null ? v : Math.max(supplyV, v);
              relatedWireIds.push(lw.id);
            }
          }
        }

        if (supplyV === null) continue;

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

/** Rule 10: Capacitor connected to a rail exceeding its typed ratedVoltageV. */
const capacitorOvervoltageRule: SafetyRule = {
  id: "capacitor-overvoltage",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];

    for (const cap of diagram.boards) {
      if (cap.kind !== "capacitor") continue;
      const capProps = resolveComponentProps(cap);
      const ratedV = Number(capProps.ratedVoltageV);
      if (!Number.isFinite(ratedV) || ratedV <= 0) continue;

      const capWires = diagram.wires.filter(
        (w) => w.fromBoardId === cap.id || w.toBoardId === cap.id,
      );

      for (const w of capWires) {
        const otherBoardId = w.fromBoardId === cap.id ? w.toBoardId : w.fromBoardId;
        const otherPinRef = w.fromBoardId === cap.id ? w.toRef : w.fromRef;
        const otherBoard = diagram.boardMap.get(otherBoardId);
        const otherPin = diagram.pinMap.get(otherPinRef);
        if (!otherBoard || !otherPin || otherPin.role === "gnd") continue;

        const railV = resolvePinRailVoltage(otherPin, otherBoard);
        if (railV === null || railV <= 0) continue;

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
        } else if (cap.polarized && railV > ratedV * 0.85) {
          issues.push({
            id: `cap-margin-${cap.id}-${w.id}`,
            ruleId: this.id,
            severity: "warning",
            title: `Tight Capacitor Voltage Margin`,
            message: `"${cap.name}" (${ratedV}V rating) is operating near its limit on a ${railV}V rail. Standard practice is ≥1.5×–2× rail voltage.`,
            wireIds: [w.id],
            boardIds: [cap.id, otherBoard.id],
          });
        }
      }
    }

    return issues;
  },
};

/** Rule 11: MOSFET Vgs(th) too high for the driving MCU's logic voltage (e.g. 3.3V ESP32 driving 4V-threshold MOSFET). */
const mosfetGateThresholdRule: SafetyRule = {
  id: "mosfet-gate-threshold",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];

    for (const mosfet of diagram.boards) {
      if (mosfet.kind !== "mosfet") continue;
      const props = resolveComponentProps(mosfet);
      const vgsTh = Number(props.vgsThresholdV);
      if (!Number.isFinite(vgsTh) || vgsTh <= 0) continue;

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
          const nextWire = diagram.wires.find(
            (rw) =>
              rw.id !== w.id &&
              (rw.fromBoardId === driverBoard!.id || rw.toBoardId === driverBoard!.id),
          );
          if (nextWire) {
            const nextBoardId =
              nextWire.fromBoardId === driverBoard.id ? nextWire.toBoardId : nextWire.fromBoardId;
            const nextPinRef =
              nextWire.fromBoardId === driverBoard.id ? nextWire.toRef : nextWire.fromRef;
            const nextPin = diagram.pinMap.get(nextPinRef);
            if (nextPin && nextPin.role !== "gnd") {
              driverBoard = diagram.boardMap.get(nextBoardId);
              driverPin = nextPin;
              wireIds.push(nextWire.id);
            }
          }
        }

        if (!driverBoard || !driverPin || driverBoard.kind !== "mcu") continue;
        if (driverPin.role === "gnd") continue;
        const logicV = resolvePinRailVoltage(driverPin, driverBoard);
        if (logicV === null || logicV <= 0) continue;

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

/** Rule 12: Revision-aware board pin constraints (PSRAM-reserved pins, boot strapping hints, servo on MCU 3.3V). */
const boardPinConstraintsRule: SafetyRule = {
  id: "board-pin-constraints",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    const seen = new Set<string>();

    for (const w of diagram.wires) {
      const endpoints = [
        { pin: diagram.pinMap.get(w.fromRef)!, board: diagram.boardMap.get(w.fromBoardId)!, otherPin: diagram.pinMap.get(w.toRef)!, otherBoard: diagram.boardMap.get(w.toBoardId)! },
        { pin: diagram.pinMap.get(w.toRef)!, board: diagram.boardMap.get(w.toBoardId)!, otherPin: diagram.pinMap.get(w.fromRef)!, otherBoard: diagram.boardMap.get(w.fromBoardId)! },
      ];

      for (const { pin, board, otherPin, otherBoard } of endpoints) {
        // 1. ESP32-S3-DevKitC-1 N16R8 Octal PSRAM reserved pins (GPIO35, GPIO36, GPIO37)
        if (
          board.template === "espressif/esp32-s3-devkitc-1-n16r8" &&
          /^(?:GPIO|IO)?(?:35|36|37)$/i.test(pin.id)
        ) {
          const key = `psram-${pin.ref}`;
          if (!seen.has(key)) {
            seen.add(key);
            issues.push({
              id: key,
              ruleId: this.id,
              severity: "error",
              title: `Octal PSRAM Pin Conflict (${pin.id})`,
              message: `On ${board.name} (N16R8), ${pin.id} is internally wired to the 8 MB Octal PSRAM chip and cannot be used for external peripherals.`,
              wireIds: [w.id],
              boardIds: [board.id],
            });
          }
          continue;
        }

        // 2. High-current servo powered straight off an MCU's 3.3V regulator pin
        if (
          board.kind === "servo" &&
          isPositivePower(pin) &&
          otherBoard.kind === "mcu" &&
          otherPin.role === "power_3v3"
        ) {
          const stallMa = Number(resolveComponentProps(board).stallCurrentMa) || 650;
          if (stallMa >= 250) {
            const key = `servo-3v3-${board.id}-${otherBoard.id}`;
            if (!seen.has(key)) {
              seen.add(key);
              issues.push({
                id: key,
                ruleId: this.id,
                severity: "warning",
                title: `Servo Powered from MCU 3.3V Pin`,
                message: `"${board.name}" can draw up to ${stallMa} mA at stall — powering it from "${otherBoard.name}"'s 3.3V pin risks brown-outs or regulator damage. Use an external 5V PSU with shared GND.`,
                wireIds: [w.id],
                boardIds: [board.id, otherBoard.id],
              });
            }
          }
        }

        // 3. Boot / Strapping pin informational callout from manufacturer profile
        const profileEntry = lookupPinProfile(board, pin);
        if (profileEntry?.strapping) {
          const key = `strapping-${pin.ref}`;
          if (!seen.has(key)) {
            seen.add(key);
            issues.push({
              id: key,
              ruleId: this.id,
              severity: "info",
              title: `Boot Strapping Pin (${pin.ref})`,
              message: profileEntry.note
                ? `"${pin.ref}" is a boot-sensitive strapping pin: ${profileEntry.note}.`
                : `"${pin.ref}" is a boot-sensitive strapping pin on ${board.name} — verify external circuitry won't prevent boot.`,
              wireIds: [w.id],
              boardIds: [board.id],
            });
          }
        }
      }
    }

    return issues;
  },
};

export interface RailLoadEntry {
  boardId: string;
  boardName: string;
  typicalMa: number;
  peakMa: number;
}

export interface RailBudgetSummary {
  sourceBoardId: string;
  sourceName: string;
  railLabel: string;
  limitMa: number;
  loadTypicalMa: number;
  loadPeakMa: number;
  loads: RailLoadEntry[];
  wireIds: string[];
  overloadedTypical: boolean;
  overloadedPeak: boolean;
}

export interface ActivePowerSourceSummary {
  boardId: string;
  name: string;
  kind: "usb" | "psu" | "battery" | "regulator";
  voltageLabel: string;
  maxMa: number;
}

export interface PowerBudgetOptions {
  /** Optional live USB cable override per MCU boardId (true = plugged in, false = unplugged). */
  mcuUsbPower?: Record<string, boolean>;
  /** When true, MCUs are not assumed to have an invisible USB supply; power must come from a wired PSU/Battery/USB block. */
  requireExplicitPowerSource?: boolean;
}

export interface PowerBudgetReport {
  totalTypicalMa: number;
  totalPeakMa: number;
  rails: RailBudgetSummary[];
  activeSources: ActivePowerSourceSummary[];
}

function getBoardCurrentDraw(board: NormalizedBoard): { typicalMa: number; peakMa: number } {
  const db = getBoardDatabaseEntry(board.template);
  if (db?.electrical) {
    return { typicalMa: db.electrical.typicalMa, peakMa: db.electrical.peakMa };
  }
  switch (board.kind) {
    case "servo":
      return { typicalMa: 100, peakMa: 550 };
    case "motor":
      return { typicalMa: 200, peakMa: 800 };
    case "buzzer":
      return { typicalMa: 20, peakMa: 30 };
    case "led":
      return { typicalMa: 15, peakMa: 20 };
    case "display":
      return { typicalMa: 25, peakMa: 50 };
    case "sensor":
      return { typicalMa: 5, peakMa: 10 };
    case "actuator":
      return { typicalMa: 15, peakMa: 80 };
    default:
      return { typicalMa: 0, peakMa: 0 };
  }
}

function estimateBatteryMaxMa(board: NormalizedBoard): { voltageLabel: string; limitMa: number } {
  const props = resolveComponentProps(board);
  const v = Number(props.nominalVoltageV) || board.voltage?.min || 9;
  const chem = String(props.chemistry ?? "").toLowerCase();
  const voltageLabel = `${v}V Battery`;
  if (/lipo|li-ion|18650|lithium/i.test(chem) || Math.abs(v - 3.7) < 0.2 || Math.abs(v - 7.4) < 0.3) {
    return { voltageLabel, limitMa: 1500 };
  }
  if (/9v/i.test(board.name) || Math.abs(v - 9) < 0.2) {
    // Standard 9V alkaline block sags heavily above ~150-200 mA
    return { voltageLabel, limitMa: 200 };
  }
  return { voltageLabel, limitMa: 500 };
}

function hasWiredUsbPowerCableForBudget(
  diagram: NormalizedDiagram,
  board: NormalizedBoard,
): boolean {
  if (board.kind !== "mcu") return false;
  return diagram.wires.some((w) => {
    const isFrom = w.fromBoardId === board.id;
    const isTo = w.toBoardId === board.id;
    if (!isFrom && !isTo) return false;
    const mcuPin = diagram.pinMap.get(isFrom ? w.fromRef : w.toRef);
    const otherPin = diagram.pinMap.get(isFrom ? w.toRef : w.fromRef);
    const otherBoard = diagram.boardMap.get(isFrom ? w.toBoardId : w.fromBoardId);
    return (
      ((mcuPin?.role === "usb_power" && otherPin?.role === "usb_power") ||
        (mcuPin?.role === "barrel_power" && otherPin?.role === "barrel_power")) &&
      (otherBoard?.kind === "psu" || otherBoard?.kind === "battery") &&
      (!otherBoard || !otherPin || (getPsuChannel(otherBoard, otherPin.id)?.enabled ?? true))
    );
  });
}

function isMcuUsbActiveForBudget(
  diagram: NormalizedDiagram,
  board: NormalizedBoard,
  options?: PowerBudgetOptions,
): boolean {
  if (board.kind !== "mcu") return false;
  const db = getBoardDatabaseEntry(board.template);
  if (db?.electrical?.hasUsbPower === false) return false;
  if (/\b(pro\s*mini|attiny\d*|atmega\d+p|esp-?01)\b/i.test(`${board.template ?? ""} ${board.name}`)) {
    return false;
  }
  if (hasWiredUsbPowerCableForBudget(diagram, board)) return true;
  const override = options?.mcuUsbPower?.[board.id];
  if (override !== undefined) return override;
  if (options?.requireExplicitPowerSource) return false;
  const hasExternalSupply = diagram.wires.some((w) => {
    const isFrom = w.fromBoardId === board.id;
    const isTo = w.toBoardId === board.id;
    if (!isFrom && !isTo) return false;
    const mcuPin = diagram.pinMap.get(isFrom ? w.fromRef : w.toRef);
    const other = diagram.boardMap.get(isFrom ? w.toBoardId : w.fromBoardId);
    if (!mcuPin || !other) return false;
    return (
      (other.kind === "psu" || other.kind === "battery") &&
      (mcuPin.role === "power_5v" || mcuPin.role === "power_vin" || mcuPin.role === "usb_power" || mcuPin.role === "barrel_power")
    );
  });
  return !hasExternalSupply;
}

function getRailOutputLimitMa(
  diagram: NormalizedDiagram,
  board: NormalizedBoard,
  pin: NormalizedPin,
  options?: PowerBudgetOptions,
): { label: string; limitMa: number } | null {
  if (board.kind === "psu") {
    const c = getPsuChannel(board, pin.id);
    if (c) return c.enabled ? { label: c.label, limitMa: c.maxCurrentA * 1000 } : null;
    const props = resolveComponentProps(board);
    const maxA = Number(props.maxCurrentA);
    const limitMa = Number.isFinite(maxA) && maxA > 0 ? Math.round(maxA * 1000) : 2000;
    return { label: pin.label || "VOUT", limitMa };
  }
  if (board.kind === "battery") {
    const { voltageLabel, limitMa } = estimateBatteryMaxMa(board);
    return { label: voltageLabel, limitMa };
  }
  if (board.kind === "regulator") {
    const props = resolveComponentProps(board);
    const maxMa = Number(props.maxCurrentMa);
    const limitMa = Number.isFinite(maxMa) && maxMa > 0 ? Math.round(maxMa) : 800;
    if (/out/i.test(pin.id) || /out/i.test(pin.label)) {
      return { label: pin.label || "OUT", limitMa };
    }
    return null;
  }
  if (board.kind === "mcu") {
    const db = getBoardDatabaseEntry(board.template);
    const limits = db?.electrical?.railOutputMaxMa;
    const usbActive = isMcuUsbActiveForBudget(diagram, board, options);
    if (pin.role === "power_3v3") {
      return { label: "3.3V", limitMa: limits?.["3v3"] ?? 300 };
    }
    if (pin.role === "power_5v" && usbActive) {
      return { label: "5V (USB)", limitMa: limits?.["5v"] ?? 500 };
    }
  }
  return null;
}

/**
 * Computes a dynamic datasheet-grounded power budget across the bench and per positive power source rail.
 */
export function computePowerBudget(
  diagram: NormalizedDiagram,
  options?: PowerBudgetOptions,
): PowerBudgetReport {
  let totalTypicalMa = 0;
  let totalPeakMa = 0;
  const activeSources: ActivePowerSourceSummary[] = [];

  for (const board of diagram.boards) {
    const draw = getBoardCurrentDraw(board);
    totalTypicalMa += draw.typicalMa;
    totalPeakMa += draw.peakMa;

    if (isBenchPsu(board)) {
      for (const definition of PSU_CHANNELS) {
        const c = getPsuChannel(board, definition.pinId)!;
        if (c.enabled) activeSources.push({ boardId: board.id, name: `${board.name} · ${c.label}`, kind: "psu", voltageLabel: `${c.voltageV}V`, maxMa: c.maxCurrentA * 1000 });
      }
    } else if (board.kind === "psu") {
      const props = resolveComponentProps(board);
      const v = Number(props.outputVoltageV) || board.voltage?.min || 5;
      const maxA = Number(props.maxCurrentA);
      const maxMa = Number.isFinite(maxA) && maxA > 0 ? Math.round(maxA * 1000) : 2000;
      activeSources.push({
        boardId: board.id,
        name: board.name,
        kind: "psu",
        voltageLabel: `${v}V DC`,
        maxMa,
      });
    } else if (board.kind === "battery") {
      const { voltageLabel, limitMa } = estimateBatteryMaxMa(board);
      activeSources.push({
        boardId: board.id,
        name: board.name,
        kind: "battery",
        voltageLabel,
        maxMa: limitMa,
      });
    } else if (
      board.kind === "mcu" &&
      isMcuUsbActiveForBudget(diagram, board, options) &&
      !hasWiredUsbPowerCableForBudget(diagram, board)
    ) {
      const db = getBoardDatabaseEntry(board.template);
      activeSources.push({
        boardId: board.id,
        name: board.name,
        kind: "usb",
        voltageLabel: "USB 5V",
        maxMa: db?.electrical?.railOutputMaxMa?.["5v"] ?? 500,
      });
    }
  }

  // Build adjacency graph restricted to positive power pins (plus power bus rails)
  const adj = new Map<string, Array<{ nextRef: string; wireId: string }>>();
  for (const w of diagram.wires) {
    const fp = diagram.pinMap.get(w.fromRef);
    const tp = diagram.pinMap.get(w.toRef);
    if (!fp || !tp) continue;
    if (!isPositivePower(fp) && !isPositivePower(tp)) continue;
    if (fp.role === "gnd" || tp.role === "gnd") continue;
    const fa = adj.get(w.fromRef) ?? [];
    fa.push({ nextRef: w.toRef, wireId: w.id });
    adj.set(w.fromRef, fa);
    const ta = adj.get(w.toRef) ?? [];
    ta.push({ nextRef: w.fromRef, wireId: w.id });
    adj.set(w.toRef, ta);
  }

  const rails: RailBudgetSummary[] = [];
  const seenSourceRails = new Set<string>();

  for (const srcBoard of diagram.boards) {
    for (const srcPin of srcBoard.pins) {
      if (!isPositivePower(srcPin)) continue;
      const railInfo = getRailOutputLimitMa(diagram, srcBoard, srcPin, options);
      if (!railInfo) continue;

      const railKey = `${srcBoard.id}::${railInfo.label}`;
      if (seenSourceRails.has(railKey)) continue;

      // Seed BFS with all pins on srcBoard matching this same rail (e.g., 3V3 and 3V3_2)
      const startPins = srcBoard.pins.filter(
        (p) =>
          isPositivePower(p) &&
          getRailOutputLimitMa(diagram, srcBoard, p, options)?.label === railInfo.label,
      );
      const visitedPins = new Set<string>(startPins.map((p) => p.ref));
      const queue = startPins.map((p) => p.ref);
      const wireIds = new Set<string>();
      const loadBoards = new Map<string, RailLoadEntry>();
      let hasExternalHigherSupply = false;

      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const edge of adj.get(cur) ?? []) {
          wireIds.add(edge.wireId);
          if (visitedPins.has(edge.nextRef)) continue;
          visitedPins.add(edge.nextRef);
          queue.push(edge.nextRef);

          const pin = diagram.pinMap.get(edge.nextRef);
          if (!pin) continue;
          const b = diagram.boardMap.get(pin.boardId);
          if (!b || b.id === srcBoard.id) continue;

          // If a PSU/battery is feeding an MCU's 5V pin, don't blame the MCU's USB rail for external PSU loads
          if (srcBoard.kind === "mcu" && (b.kind === "psu" || b.kind === "battery")) {
            hasExternalHigherSupply = true;
          }

          // Pass through breadboard power rails internally
          if (b.kind === "rail") {
            for (const rp of b.pins) {
              if (isPositivePower(rp) && !visitedPins.has(rp.ref)) {
                visitedPins.add(rp.ref);
                queue.push(rp.ref);
              }
            }
            continue;
          }

          if (!loadBoards.has(b.id)) {
            const draw = getBoardCurrentDraw(b);
            if (draw.typicalMa > 0 || draw.peakMa > 0) {
              loadBoards.set(b.id, {
                boardId: b.id,
                boardName: b.name,
                typicalMa: draw.typicalMa,
                peakMa: draw.peakMa,
              });
            }
          }
        }
      }

      if (loadBoards.size === 0 || hasExternalHigherSupply) continue;
      seenSourceRails.add(railKey);

      const loads = [...loadBoards.values()];
      const loadTypicalMa = loads.reduce((s, l) => s + l.typicalMa, 0);
      const loadPeakMa = loads.reduce((s, l) => s + l.peakMa, 0);

      rails.push({
        sourceBoardId: srcBoard.id,
        sourceName: srcBoard.name,
        railLabel: railInfo.label,
        limitMa: railInfo.limitMa,
        loadTypicalMa,
        loadPeakMa,
        loads,
        wireIds: [...wireIds],
        overloadedTypical: loadTypicalMa > railInfo.limitMa,
        overloadedPeak: loadPeakMa > railInfo.limitMa,
      });
    }
  }

  return { totalTypicalMa, totalPeakMa, rails, activeSources };
}

/** Rule 13: Real-world Power Budget & Onboard Regulator Overload Guardrail */
const powerBudgetRule: SafetyRule = {
  id: "power-budget-limit",
  evaluate(diagram) {
    const budget = computePowerBudget(diagram);
    const issues: SafetyIssue[] = [];

    for (const rail of budget.rails) {
      if (!rail.overloadedTypical && !rail.overloadedPeak) continue;
      const loadSummary = rail.loads.map((l) => `${l.boardName} (${l.peakMa} mA peak)`).join(", ");
      const isError = rail.overloadedTypical;
      issues.push({
        id: `power-budget-${rail.sourceBoardId}-${rail.railLabel}`,
        ruleId: this.id,
        severity: isError ? "error" : "warning",
        title: `${rail.sourceName} ${rail.railLabel} Power Limit Exceeded`,
        message: `${rail.sourceName}'s ${rail.railLabel} output is rated for ~${rail.limitMa} mA max, but connected loads (${loadSummary}) draw ${rail.loadTypicalMa} mA typical / ${rail.loadPeakMa} mA peak. Power high-draw loads from an external PSU or buck converter (sharing GND).`,
        wireIds: rail.wireIds,
        boardIds: [rail.sourceBoardId, ...rail.loads.map((l) => l.boardId)],
      });
    }
    return issues;
  },
};

/** Rule 14: I2C 7-bit Address Collision Detector (aware of AD0 / SDO address pins!) */
const i2cAddressConflictRule: SafetyRule = {
  id: "i2c-address-conflict",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];

    const sdaAdj = new Map<string, Array<{ nextRef: string; wireId: string }>>();
    const sdaPins: NormalizedPin[] = [];
    for (const pin of diagram.pinMap.values()) {
      if (pin.role === "i2c_sda" || /^sda$/i.test(pin.id) || /^sda$/i.test(pin.label)) {
        sdaPins.push(pin);
      }
    }

    for (const w of diagram.wires) {
      const fp = diagram.pinMap.get(w.fromRef);
      const tp = diagram.pinMap.get(w.toRef);
      if (!fp || !tp) continue;
      const isSdaWire =
        fp.role === "i2c_sda" ||
        tp.role === "i2c_sda" ||
        /^sda$/i.test(fp.id) ||
        /^sda$/i.test(tp.id);
      if (!isSdaWire) continue;
      const fa = sdaAdj.get(w.fromRef) ?? [];
      fa.push({ nextRef: w.toRef, wireId: w.id });
      sdaAdj.set(w.fromRef, fa);
      const ta = sdaAdj.get(w.toRef) ?? [];
      ta.push({ nextRef: w.fromRef, wireId: w.id });
      sdaAdj.set(w.toRef, ta);
    }

    const visited = new Set<string>();
    const isAddrPinPulledHigh = (board: NormalizedBoard): boolean => {
      const addrPin = board.pins.find((p) => /^(ad0|sdo|addr|sa0)$/i.test(p.id) || /^(ad0|sdo|addr|sa0)$/i.test(p.label));
      if (!addrPin) return false;
      return diagram.wires.some((w) => {
        if (w.fromRef !== addrPin.ref && w.toRef !== addrPin.ref) return false;
        const other = diagram.pinMap.get(w.fromRef === addrPin.ref ? w.toRef : w.fromRef);
        return Boolean(other && isPositivePower(other));
      });
    };

    for (const startPin of sdaPins) {
      if (visited.has(startPin.ref)) continue;
      const queue = [startPin.ref];
      visited.add(startPin.ref);
      const busBoards = new Set<string>();
      const busWireIds = new Set<string>();

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const p = diagram.pinMap.get(cur);
        if (p) busBoards.add(p.boardId);
        for (const e of sdaAdj.get(cur) ?? []) {
          busWireIds.add(e.wireId);
          if (!visited.has(e.nextRef)) {
            visited.add(e.nextRef);
            queue.push(e.nextRef);
          }
        }
      }

      if (busBoards.size < 2) continue;

      const byAddress = new Map<string, Array<{ board: NormalizedBoard; hint?: string }>>();
      for (const bId of busBoards) {
        const b = diagram.boardMap.get(bId);
        if (!b || b.kind === "mcu") continue;
        const db = getBoardDatabaseEntry(b.template);
        const elec = db?.electrical;
        if (!elec?.defaultI2cAddress) continue;
        const effectiveAddr =
          elec.altI2cAddress && isAddrPinPulledHigh(b)
            ? elec.altI2cAddress
            : elec.defaultI2cAddress;
        const list = byAddress.get(effectiveAddr.toUpperCase()) ?? [];
        list.push({ board: b, hint: elec.i2cAddrHint });
        byAddress.set(effectiveAddr.toUpperCase(), list);
      }

      for (const [addr, group] of byAddress.entries()) {
        if (group.length < 2) continue;
        const names = group.map((g) => `"${g.board.name}"`).join(" and ");
        const hint = group.find((g) => g.hint)?.hint ?? "Use an I2C multiplexer (like TCA9548A) or change one module's address jumper";
        issues.push({
          id: `i2c-addr-${addr}-${group.map((g) => g.board.id).sort().join("-")}`,
          ruleId: this.id,
          severity: "warning",
          title: `I2C Address Conflict (${addr})`,
          message: `${names} share the same I2C bus and default address ${addr}. ${hint}.`,
          wireIds: [...busWireIds],
          boardIds: group.map((g) => g.board.id),
        });
      }
    }

    return issues;
  },
};

/** Rule 15: Shared SPI Chip-Select (CS) Pin Conflict Detector */
const spiCsConflictRule: SafetyRule = {
  id: "spi-cs-conflict",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    const mcuPinToSpiDevices = new Map<string, Array<{ board: NormalizedBoard; wireId: string }>>();

    for (const w of diagram.wires) {
      const fp = diagram.pinMap.get(w.fromRef);
      const tp = diagram.pinMap.get(w.toRef);
      if (!fp || !tp) continue;
      const fb = diagram.boardMap.get(fp.boardId);
      const tb = diagram.boardMap.get(tp.boardId);
      if (!fb || !tb) continue;

      const isCsPin = (p: NormalizedPin) =>
        p.role === "spi_cs" || /^(cs|csb|ss|nss|csn)$/i.test(p.id) || /^(cs|csb|ss|nss)$/i.test(p.label);

      if (fb.kind === "mcu" && tb.kind !== "mcu" && isCsPin(tp)) {
        const list = mcuPinToSpiDevices.get(fp.ref) ?? [];
        if (!list.some((x) => x.board.id === tb.id)) list.push({ board: tb, wireId: w.id });
        mcuPinToSpiDevices.set(fp.ref, list);
      } else if (tb.kind === "mcu" && fb.kind !== "mcu" && isCsPin(fp)) {
        const list = mcuPinToSpiDevices.get(tp.ref) ?? [];
        if (!list.some((x) => x.board.id === fb.id)) list.push({ board: fb, wireId: w.id });
        mcuPinToSpiDevices.set(tp.ref, list);
      }
    }

    for (const [mcuPinRef, devices] of mcuPinToSpiDevices.entries()) {
      if (devices.length < 2) continue;
      const mcuPin = diagram.pinMap.get(mcuPinRef)!;
      const names = devices.map((d) => `"${d.board.name}"`).join(" and ");
      issues.push({
        id: `spi-cs-${mcuPinRef}`,
        ruleId: this.id,
        severity: "error",
        title: `SPI Chip-Select (CS) Pin Conflict on ${mcuPin.label}`,
        message: `${names} both use ${mcuPinRef} as their SPI Chip Select (CS). Every SPI device on the bus must have its own separate GPIO CS pin so they don't talk over each other.`,
        wireIds: devices.map((d) => d.wireId),
        boardIds: [mcuPin.boardId, ...devices.map((d) => d.board.id)],
      });
    }

    return issues;
  },
};

const psuPortVoltageRule: SafetyRule = {
  id: "psu-port-voltage",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const w of diagram.wires) {
      for (const [sourceRef, targetRef] of [[w.fromRef, w.toRef], [w.toRef, w.fromRef]]) {
        const source = diagram.pinMap.get(sourceRef!)!;
        const target = diagram.pinMap.get(targetRef!)!;
        const board = diagram.boardMap.get(source.boardId)!;
        const targetBoard = diagram.boardMap.get(target.boardId)!;
        const c = getPsuChannel(board, source.id);
        const range = target.voltage ?? (isPositivePower(target) ? targetBoard.voltage : null);
        if (c && (target.role === "usb_power" || target.role === "barrel_power" || isPositivePower(target)) && range &&
          (c.voltageV < range.min || c.voltageV > range.max)) {
          issues.push({ id: `psu-voltage-${w.id}`, ruleId: this.id, severity: "error", title: "Incompatible supply voltage",
            message: `${c.label} is set to ${c.voltageV}V; ${targetBoard.name} ${target.label} requires ${range!.raw}.`, wireIds: [w.id], boardIds: [board.id, targetBoard.id] });
        }
      }
    }
    return issues;
  },
};

export const BUILTIN_SAFETY_RULES: readonly SafetyRule[] = [
  psuPortVoltageRule,
  directPowerShortRule,
  overvoltageMismatchRule,
  reversePolarityRule,
  ledMissingResistorRule,
  ledCurrentCheckRule,
  capacitorOvervoltageRule,
  mosfetGateThresholdRule,
  boardPinConstraintsRule,
  powerBudgetRule,
  i2cAddressConflictRule,
  spiCsConflictRule,
  uartCrossoverRule,
  i2cSwapRule,
  missingCommonGroundRule,
  wiredUnusedPinRule,
];

const CUSTOM_SAFETY_RULES = new Map<string, SafetyRule>();

/**
 * Registers a custom safety guardrail rule into the global open registry.
 * Contributors & plugins can call this to add MCU/hardware-specific checks in 1 line.
 */
export function registerSafetyRule(rule: SafetyRule): void {
  CUSTOM_SAFETY_RULES.set(rule.id, rule);
}

export function getSafetyRules(): SafetyRule[] {
  return [...BUILTIN_SAFETY_RULES, ...CUSTOM_SAFETY_RULES.values()];
}

/**
 * Runs built-in safety rules, registered plugin rules, plus any per-call custom rules.
 * Sorted with errors first, then warnings, then info.
 */
export function runSafetyChecks(
  diagram: NormalizedDiagram,
  extraRules: readonly SafetyRule[] = [],
): SafetyIssue[] {
  const allRules = [...getSafetyRules(), ...extraRules];
  const issues: SafetyIssue[] = [];
  for (const rule of allRules) {
    issues.push(...rule.evaluate(diagram));
  }
  const rank: Record<SafetySeverity, number> = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return issues;
}

export type ProposedWireStatus = "ok" | "warn" | "block";

export interface ProposedWireEvaluation {
  status: ProposedWireStatus;
  ruleId?: string;
  title?: string;
  message?: string;
}

function isAnodePin(pin: NormalizedPin): boolean {
  return /^(A|POS|\+|ANODE|\+\s*\(A\))$/i.test(pin.id) || /\+|ANODE/i.test(pin.label);
}

function isCathodePin(pin: NormalizedPin): boolean {
  return /^(K|NEG|-|CATHODE|-\s*\(K\))$/i.test(pin.id) || /(^|\s)-|CATHODE/i.test(pin.label);
}

/**
 * Evaluates a candidate pin-to-pin wire BEFORE the user clicks to connect.
 * Returns a 2-tier guardrail verdict:
 * - "block": destructive short circuits (VCC/5V/3V3/VIN <-> GND, 5V <-> 3V3 rail conflict) or self/duplicate wire.
 * - "warn": recoverable / context-dependent issues (5V/3.3V logic mismatch, TX->TX, SDA->SCL, reverse polarity, unused pin).
 * - "ok": valid connection.
 */
export function evaluateProposedWire(
  diagram: NormalizedDiagram,
  fromRef: string,
  toRef: string,
): ProposedWireEvaluation {
  if (fromRef === toRef) {
    return {
      status: "block",
      ruleId: "self-pin",
      title: "Same Pin",
      message: "Pick a different target pin to complete the wire.",
    };
  }

  const duplicate = diagram.wires.some(
    (w) =>
      (w.fromRef === fromRef && w.toRef === toRef) ||
      (w.fromRef === toRef && w.toRef === fromRef),
  );
  if (duplicate) {
    return {
      status: "block",
      ruleId: "duplicate-wire",
      title: "Wire Already Exists",
      message: `Pins ${fromRef} and ${toRef} are already connected.`,
    };
  }

  const from = diagram.pinMap.get(fromRef);
  const to = diagram.pinMap.get(toRef);
  if (!from || !to) {
    return { status: "ok" };
  }
  const fromBoard = diagram.boardMap.get(from.boardId);
  const toBoard = diagram.boardMap.get(to.boardId);
  if (!fromBoard || !toBoard) {
    return { status: "ok" };
  }

  // 0a. Hard-block: USB cable port wired to a non-USB pin
  if ((from.role === "usb_power") !== (to.role === "usb_power")) {
    return {
      status: "block",
      ruleId: "usb-port-mismatch",
      title: "USB Port Requires a USB Cable",
      message: `A USB port carries 5V + GND together in one cable — connect it only between a USB 5V Power source and a board's USB port, not a single header pin.`,
    };
  }

  // 0b. Hard-block: DC Barrel jack wired to a non-barrel pin
  if ((from.role === "barrel_power") !== (to.role === "barrel_power")) {
    return {
      status: "block",
      ruleId: "barrel-port-mismatch",
      title: "DC Barrel Jack Requires a Barrel Adapter",
      message: `A DC barrel jack carries 7–12V + GND coaxially in one plug — connect it only between a DC Barrel Adapter and a board's DC IN barrel jack.`,
    };
  }

  for (const [source, sourceBoard, target, targetBoard] of [[from, fromBoard, to, toBoard], [to, toBoard, from, fromBoard]] as const) {
    const c = getPsuChannel(sourceBoard, source.id);
    const range = target.voltage ?? (isPositivePower(target) ? targetBoard.voltage : null);
    if (c && (target.role === "usb_power" || target.role === "barrel_power" || isPositivePower(target)) && range &&
        (c.voltageV < range.min || c.voltageV > range.max)) {
      return { status: "block", ruleId: "psu-port-voltage", title: "Incompatible supply voltage", message: `${c.label} is set to ${c.voltageV}V; ${targetBoard.name} ${target.label} requires ${range!.raw}. Adjust the PSU channel first.` };
    }
  }

  // 1. Hard-block: Direct Power <-> GND dead short
  if (
    (isPositivePower(from) && to.role === "gnd") ||
    (isPositivePower(to) && from.role === "gnd")
  ) {
    return {
      status: "block",
      ruleId: "direct-power-short",
      title: "Direct Power-to-GND Short",
      message: `Connecting ${from.label} directly to ${to.label} creates a dead short circuit and can damage your power supply or board.`,
    };
  }

  // 2. Hard-block: Direct 5V <-> 3.3V power rail conflict
  if (
    (from.role === "power_5v" && to.role === "power_3v3") ||
    (to.role === "power_5v" && from.role === "power_3v3")
  ) {
    return {
      status: "block",
      ruleId: "overvoltage-rail-conflict",
      title: "5V ↔ 3.3V Power Rail Conflict",
      message: `Tying ${from.label} directly to ${to.label} feeds 5V into a 3.3V rail and can burn out regulators or chips.`,
    };
  }

  // 3. Hard-block: 5V power rail into a strictly 3.3V-max board power pin (non-VIN)
  const checkOvervoltPower = (
    srcPin: NormalizedPin,
    dstPin: NormalizedPin,
    dstBoard: NormalizedBoard,
  ): ProposedWireEvaluation | null => {
    if (srcPin.role === "power_5v" && isPositivePower(dstPin) && dstPin.role !== "power_vin") {
      const dstRange = effectiveVoltage(dstPin, dstBoard);
      if (dstRange && dstRange.max <= 3.6) {
        return {
          status: "block",
          ruleId: "overvoltage-power-board",
          title: `5V into 3.3V Board (${dstBoard.name})`,
          message: `Feeds 5V into "${dstBoard.name}" (${dstRange.raw}). Use a 3.3V rail or a regulated VIN input.`,
        };
      }
    }
    return null;
  };
  const overvoltBlock =
    checkOvervoltPower(from, to, toBoard) ?? checkOvervoltPower(to, from, fromBoard);
  if (overvoltBlock) return overvoltBlock;

  // 4. Warn: Reversed polarity on LED or electrolytic capacitor
  const checkRevPol = (
    partBoard: NormalizedBoard,
    partPin: NormalizedPin,
    otherPin: NormalizedPin,
  ): ProposedWireEvaluation | null => {
    if (!partBoard.polarized) return null;
    if (partBoard.kind !== "led" && partBoard.kind !== "capacitor") return null;
    if (isAnodePin(partPin) && otherPin.role === "gnd") {
      return {
        status: "warn",
        ruleId: "reverse-polarity",
        title: `Reversed Polarity on ${partBoard.name}`,
        message: `Positive/Anode (${partPin.label}) to GND (${otherPin.label}). Polarized parts should wire + toward supply and − toward GND.`,
      };
    }
    if (isCathodePin(partPin) && isPositivePower(otherPin)) {
      return {
        status: "warn",
        ruleId: "reverse-polarity",
        title: `Reversed Polarity on ${partBoard.name}`,
        message: `Negative/Cathode (${partPin.label}) to positive power (${otherPin.label}). Swap + and − legs.`,
      };
    }
    return null;
  };
  const revPolWarn =
    checkRevPol(fromBoard, from, to) ?? checkRevPol(toBoard, to, from);
  if (revPolWarn) return revPolWarn;

  // 5. Warn: 5V / 3.3V logic level mismatch on signal pins
  if (!isPowerRole(from.role) && !isPowerRole(to.role)) {
    const vA = effectiveVoltage(from, fromBoard);
    const vB = effectiveVoltage(to, toBoard);
    if (vA && vB) {
      if ((vA.min >= 4.5 && vB.max <= 3.6) || (vB.min >= 4.5 && vA.max <= 3.6)) {
        return {
          status: "warn",
          ruleId: "overvoltage-mismatch",
          title: "5V / 3.3V Logic Level Mismatch",
          message: `Links ${fromBoard.name} (${vA.raw}) directly to ${toBoard.name} (${vB.raw}). Verify 5V tolerance or add a level shifter.`,
        };
      }
    }
  }

  // 6. Warn: UART TX -> TX or RX -> RX
  if (
    (from.role === "uart_tx" && to.role === "uart_tx") ||
    (from.role === "uart_rx" && to.role === "uart_rx")
  ) {
    return {
      status: "warn",
      ruleId: "uart-crossover",
      title: "UART TX/RX Usually Crosses Over",
      message: `Connects ${from.label} to ${to.label}. Standard UART connects TX → RX and RX → TX.`,
    };
  }

  // 7. Warn: I2C SDA -> SCL swap
  if (
    (from.role === "i2c_sda" && to.role === "i2c_scl") ||
    (from.role === "i2c_scl" && to.role === "i2c_sda")
  ) {
    return {
      status: "warn",
      ruleId: "i2c-swap",
      title: "Possible I2C SDA/SCL Swap",
      message: `Connects ${from.label} to ${to.label}. I2C buses normally wire SDA → SDA and SCL → SCL.`,
    };
  }

  // 8. Warn: Unused / NC pin
  if (from.unused || to.unused) {
    const bad = from.unused ? from : to;
    return {
      status: "warn",
      ruleId: "wired-unused-pin",
      title: "Unused / NC Pin",
      message: `Pin "${bad.ref}" is marked unused / leave disconnected.`,
    };
  }

  return { status: "ok" };
}
