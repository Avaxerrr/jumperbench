import type { NormalizedBoard, NormalizedDiagram, NormalizedPin, NormalizedWire } from "./schema.js";
import { isPowerRole } from "./schema.js";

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
      if (from.role === "gnd" && to.role === "gnd") {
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

export const BUILTIN_SAFETY_RULES: readonly SafetyRule[] = [
  directPowerShortRule,
  overvoltageMismatchRule,
  reversePolarityRule,
  ledMissingResistorRule,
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
