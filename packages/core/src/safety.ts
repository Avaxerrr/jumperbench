import { buildSourceReferences } from "./parts/sourceReferences.js";
import { findSupplyVoltageMismatches } from "./parts/supplyChecks.js";
import { buildContinuityGraph, buildFirmwareGraph, buildPowerGraph } from "./parts/connectivity.js";
import { getPartCableReturn } from "./parts/power.js";
import { findPartPowerCable, getPartPowerLoads, isPartPowerOutput, partHasUsbPower, resolvePartPowerSource } from "./parts/power.js";
import { DEFAULT_SIMULATION_INPUT, type SimulationInputState } from "./simulate.js";
import { getPartDefinition, getPartPowerSources, getPartSimulation, isPartController, listComponentDefinitions } from "./parts/registry.js";
import { isPositivePower } from "./safety/electrical.js";
import { ledMissingResistorRule, ledCurrentCheckRule } from "./parts/led/safety.js";
import { capacitorOvervoltageRule } from "./parts/capacitor/safety.js";
import { mosfetGateThresholdRule } from "./parts/mosfet/safety.js";
import { getPsuChannel, isBenchPsu, PSU_CHANNELS } from "./powerSupply.js";
import type { NormalizedBoard, NormalizedDiagram, NormalizedPin, NormalizedWire, VoltageRange } from "./schema.js";
import { isPowerRole, isUartRole, resolvePinRef } from "./schema.js";
import { resolveComponentProps } from "./componentSpecs.js";
import { lookupPinProfile } from "./boardProfiles.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";
import { computePowerAccounting, type PowerAccountingReport } from "./powerAccounting.js";
import { getPowerProfileLoads, resolvePowerProfile } from "./powerProfiles.js";
import { profileLoadCurrentA } from "./powerProfileSimulation.js";
import {getPinSignalDomain} from './signalDomains.js';
import {findSignalDomainIssues} from './parts/signalDomainChecks.js';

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



function effectiveVoltage(pin: NormalizedPin, board: NormalizedBoard) {
  return pin.voltage ?? board.voltage;
}

/** Declared signal voltage ranges may differ at any logic level, including 1.8V. */
function signalVoltageMismatch(a: VoltageRange, b: VoltageRange) {
  if (a.min <= b.max + 1e-7 && b.min <= a.max + 1e-7) return null;
  const legacy5v = (a.min >= 4.5 && b.max <= 3.6) || (b.min >= 4.5 && a.max <= 3.6);
  return {
    divider: legacy5v,
    title: legacy5v ? "5V / 3.3V Logic Level Mismatch" : `${a.raw} / ${b.raw} Logic Level Mismatch`,
    advice: legacy5v ? "Verify 5V tolerance or add a level shifter" : "Verify both pin voltage limits or add a suitable level shifter",
  };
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
    const references = buildSourceReferences(diagram, DEFAULT_SIMULATION_INPUT);
    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      if (
        ((isPositivePower(from) || isPartPowerOutput(diagram.boardMap.get(from.boardId)!, from.id)) && to.role === "gnd" && !references.isSeriesConnection(from.ref, to.ref)) ||
        ((isPositivePower(to) || isPartPowerOutput(diagram.boardMap.get(to.boardId)!, to.id)) && from.role === "gnd" && !references.isSeriesConnection(to.ref, from.ref))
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

      // Check incompatible declared signal voltage ranges.
      if (!isPowerRole(from.role) && !isPowerRole(to.role)&&!getPinSignalDomain(fromBoard,from.id)&&!getPinSignalDomain(toBoard,to.id)) {
        const vA = effectiveVoltage(from, fromBoard);
        const vB = effectiveVoltage(to, toBoard);
        if (vA && vB) {
          const mismatch = signalVoltageMismatch(vA, vB);
          if (mismatch) {
            issues.push({
              id: `logic-level-${wire.id}`,
              ruleId: this.id,
              severity: "warning",
              title: mismatch.title,
              message: `Signal "${wire.fromRef} → ${wire.toRef}" links ${fromBoard.name} (${vA.raw}) and ${toBoard.name} (${vB.raw}). ${mismatch.advice}${mismatch.divider ? " / voltage divider" : ""}.`,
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

function uartConflict(from: NormalizedPin, to: NormalizedPin) {
  if (!isUartRole(from.role) || from.role !== to.role) return null;
  const direction = from.role === "uart_tx" ? "TX" : "RX";
  return {
    ruleId: "uart-crossover",
    title: "UART TX/RX Usually Crosses Over",
    message: `${from.ref} and ${to.ref} are both ${direction}. Standard UART connects TX to RX. Check the assigned roles and board markings.`,
  };
}

function unassignedUart(from: NormalizedPin, to: NormalizedPin) {
  const [gpio, uart] = from.role === "gpio" ? [from, to] : [to, from];
  if (gpio.role !== "gpio" || !isUartRole(uart.role) || gpio.unused || uart.unused) return null;
  const expected = uart.role === "uart_tx" ? "RX" : "TX";
  return {
    ruleId: "uart-unassigned",
    title: "UART direction unassigned",
    message: `${gpio.ref} has no UART role. If firmware uses it as ${expected} for ${uart.ref}, choose UART ${expected} in Edit Pin or set ${gpio.boardId}.uartRoles.${gpio.id} to uart_${expected.toLowerCase()}.`,
  };
}

/** Rule 3: UART TX->TX or RX->RX instead of crossover TX->RX. */
const uartCrossoverRule: SafetyRule = {
  id: "uart-crossover",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const wire of diagram.wires) {
      const from = diagram.pinMap.get(wire.fromRef)!;
      const to = diagram.pinMap.get(wire.toRef)!;
      const conflict = uartConflict(from, to);
      if (conflict) {
        issues.push({
          id: `uart-same-${wire.id}`,
          ...conflict,
          severity: "warning",
          wireIds: [wire.id],
          boardIds: [wire.fromBoardId, wire.toBoardId],
        });
      }
    }
    return issues;
  },
};

const uartUnassignedRule: SafetyRule = {
  id: "uart-unassigned",
  evaluate(diagram) {
    const issues: SafetyIssue[] = [];
    for (const wire of diagram.wires) {
      const notice = unassignedUart(diagram.pinMap.get(wire.fromRef)!, diagram.pinMap.get(wire.toRef)!);
      if (notice) issues.push({
        id: `uart-unassigned-${wire.id}`,
        ...notice,
        severity: "info",
        wireIds: [wire.id],
        boardIds: [wire.fromBoardId, wire.toBoardId],
      });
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
    const groundGraph = buildContinuityGraph(diagram, { ...DEFAULT_SIMULATION_INPUT, powered: false });
    const reportedPairs = new Set<string>();
    const issues: SafetyIssue[] = [];

    for (const wire of diagram.wires) {
      if (wire.fromBoardId === wire.toBoardId) continue;
      if (wire.isPower) continue;

      const boardA = diagram.boardMap.get(wire.fromBoardId)!;
      const boardB = diagram.boardMap.get(wire.toBoardId)!;
      const groundA = getPartCableReturn(boardA, diagram.pinMap.get(wire.fromRef)!.id);
      const groundB = getPartCableReturn(boardB, diagram.pinMap.get(wire.toRef)!.id);
      if (!groundA || !groundB) continue;

      const pairKey = [groundA.ref, groundB.ref].sort().join("::");
      if (reportedPairs.has(pairKey)) continue;

      if (!groundGraph.walk([groundA.ref]).refs.has(groundB.ref)) {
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




/** Rule 9: Real Ohm's-law LED current check: I = (Vs - Vf) / R using typed props. */


/** Rule 10: Capacitor connected to a rail exceeding its typed ratedVoltageV. */


/** Rule 11: MOSFET Vgs(th) too high for the driving MCU's logic voltage (e.g. 3.3V ESP32 driving 4V-threshold MOSFET). */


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
          isPartController(otherBoard) &&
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

export type PowerRatingBasis = "documented" | "measured" | "estimate" | "configured";

export interface UnknownPowerLoad {
  boardId: string;
  boardName: string;
}

export interface RailLoadEntry {
  boardId: string;
  boardName: string;
  typicalMa: number;
  peakMa: number;
  ratingBasis?: PowerRatingBasis;
}

export interface RailBudgetSummary {
  sourceBoardId: string;
  sourceName: string;
  railLabel: string;
  railId: string;
  limitMa: number;
  limitBasis?: PowerRatingBasis;
  loadTypicalMa: number;
  loadPeakMa: number;
  loads: RailLoadEntry[];
  /** Reached controller boards whose unspecified draw is excluded from numeric totals. */
  unknownLoads?: UnknownPowerLoad[];
  wireIds: string[];
  overloadedTypical: boolean;
  overloadedPeak: boolean;
}

export interface ActivePowerSourceSummary {
  boardId: string;
  name: string;
  kind: "usb" | "psu" | "battery" | "regulator" | "custom";
  sourcePinId?: string;
  voltageLabel: string;
  maxMa?: number;
  limitBasis?: PowerRatingBasis;
}

/** Live controls are available to part-specific conductive power paths. */
export interface PowerBudgetOptions extends Partial<SimulationInputState> {}

export interface PowerBudgetReport {
  totalTypicalMa: number;
  totalPeakMa: number;
  rails: RailBudgetSummary[];
  activeSources: ActivePowerSourceSummary[];
  /** Parts without a declared current draw; excluded from numeric totals. */
  unknownLoads?: UnknownPowerLoad[];
  hasEstimatedDraw?: boolean;
  /** Topology-aware nominal planning by supply port; primary input watts counted once. */
  accounting?: PowerAccountingReport;
}

interface BoardCurrentDraw { typicalMa: number; peakMa: number; known: boolean; ratingBasis: PowerRatingBasis }

function getBoardCurrentDraw(board: NormalizedBoard, inputPins?: ReadonlySet<string>): BoardCurrentDraw {
  const profile = resolvePowerProfile(board);
  if (profile?.kind === "reference") return { typicalMa: 0, peakMa: 0, known: false, ratingBasis: profile.evidence?.basis ?? "configured" };
  if (profile?.kind === "load" || profile?.kind === "system") return getPowerProfileLoads(board).filter(load => !inputPins || inputPins.has(load.pinId)).reduce<BoardCurrentDraw>((sum, load) => ({
    ...sum, typicalMa: sum.typicalMa + profileLoadCurrentA(load, load.nominalVoltageV) * 1000,
    peakMa: sum.peakMa + profileLoadCurrentA(load, load.nominalVoltageV, true) * 1000,
    known: sum.known && load.model.type !== "unknown",
  }), { typicalMa: 0, peakMa: 0, known: true, ratingBasis: profile.evidence?.basis ?? "configured" });
  if (profile?.kind === "converter" || profile?.kind === "battery") return { typicalMa: 0, peakMa: 0, known: true, ratingBasis: profile.evidence?.basis ?? "configured" };
  if (getPartDefinition(board)?.power?.loads) return getPartPowerLoads(board).filter(load => !inputPins || inputPins.has(load.pinId))
    .reduce<BoardCurrentDraw>((sum, load) => ({ ...sum, typicalMa: sum.typicalMa + load.typicalMa, peakMa: sum.peakMa + load.peakMa }), { typicalMa: 0, peakMa: 0, known: true, ratingBasis: "configured" });
  const draw = getPartDefinition(board)?.power?.draw?.(board);
  if (draw) return { ...draw, known: true, ratingBasis: "configured" };
  const db = getBoardDatabaseEntry(board.template);
  if (typeof db?.electrical?.typicalMa === "number" && typeof db.electrical.peakMa === "number") {
    return { typicalMa: db.electrical.typicalMa, peakMa: db.electrical.peakMa, known: true, ratingBasis: db.electrical.ratingBasis ?? "documented" };
  }
  if (db || isPartController(board) || !getPartDefinition(board) || ["module", "sensor", "display", "actuator", "motor", "servo", "buzzer"].includes(board.kind)) return { typicalMa: 0, peakMa: 0, known: false, ratingBasis: "estimate" };
  const estimated = { known: true, ratingBasis: "estimate" as const };
  switch (board.kind) {
    case "servo":
      return { ...estimated, typicalMa: 100, peakMa: 550 };
    case "motor":
      return { ...estimated, typicalMa: 200, peakMa: 800 };
    case "buzzer":
      return { ...estimated, typicalMa: 20, peakMa: 30 };
    case "led":
      return { ...estimated, typicalMa: 15, peakMa: 20 };
    case "display":
      return { ...estimated, typicalMa: 25, peakMa: 50 };
    case "sensor":
      return { ...estimated, typicalMa: 5, peakMa: 10 };
    case "actuator":
      return { ...estimated, typicalMa: 15, peakMa: 80 };
    default:
      return { typicalMa: 0, peakMa: 0, known: true, ratingBasis: "configured" };
  }
}

function estimateBatteryMaxMa(board: NormalizedBoard): { voltageLabel: string; limitMa: number } {
  const props = resolveComponentProps(board);
  const v = Number(props.nominalVoltageV) || board.voltage?.min || 9;
  const chem = String(props.chemistry ?? "").toLowerCase();
  const voltageLabel = `${v}V Battery`;
  const configured = Number(props.maxCurrentMa);
  if (Number.isFinite(configured) && configured > 0) return { voltageLabel, limitMa: configured };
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
  role?: "usb_power" | "barrel_power",
): boolean {
  if (board.kind !== "mcu") return false;
  return role ? findPartPowerCable(diagram, board, role) !== null :
    findPartPowerCable(diagram, board, "usb_power") !== null || findPartPowerCable(diagram, board, "barrel_power") !== null;
}

function isMcuUsbActiveForBudget(
  diagram: NormalizedDiagram,
  board: NormalizedBoard,
  options?: PowerBudgetOptions,
): boolean {
  if (!partHasUsbPower(board)) return false;
  if (hasWiredUsbPowerCableForBudget(diagram, board, "barrel_power")) return true;
  const override = options?.mcuUsbPower?.[board.id];
  if (override !== undefined) return override;
  if (hasWiredUsbPowerCableForBudget(diagram, board)) return true;
  if (options?.requireExplicitPowerSource) return false;
  const hasExternalSupply = diagram.wires.some((w) => {
    const isFrom = w.fromBoardId === board.id;
    const isTo = w.toBoardId === board.id;
    if (!isFrom && !isTo) return false;
    const mcuPin = diagram.pinMap.get(isFrom ? w.fromRef : w.toRef);
    const other = diagram.boardMap.get(isFrom ? w.toBoardId : w.fromBoardId);
    const otherPin = diagram.pinMap.get(isFrom ? w.toRef : w.fromRef);
    if (!mcuPin || !other || !otherPin) return false;
    const source = resolvePartPowerSource(other, otherPin.id);
    return (
      source !== null &&
      (mcuPin.role === "power_5v" || mcuPin.role === "power_vin" || mcuPin.role === "power_3v3" || mcuPin.role === "usb_power" || mcuPin.role === "barrel_power")
    );
  });
  return !hasExternalSupply;
}

function getRailOutputLimitMa(
  diagram: NormalizedDiagram,
  board: NormalizedBoard,
  pin: NormalizedPin,
  options?: PowerBudgetOptions,
): { id: string; label: string; limitMa: number; limitBasis: PowerRatingBasis } | null {
  if (getPartDefinition(board)?.power?.sources) {
    const custom = getPartPowerSources(board).find(source => source.pinId === pin.id);
    return custom && custom.enabled !== false && custom.maxCurrentMa !== undefined ? { id: custom.railId === undefined ? `pin:${custom.pinId}` : `rail:${custom.railId}`,
      label: custom.label ?? `${custom.voltageV}V`, limitMa: custom.maxCurrentMa, limitBasis: "configured" } : null;
  }
  if (getPartSimulation(board) && ["mcu", "psu", "battery", "rail"].includes(board.kind)) return null;
  if (board.kind === "psu") {
    const c = getPsuChannel(board, pin.id);
    if (c) return c.enabled ? { id: c.id, label: c.label, limitMa: c.maxCurrentA * 1000, limitBasis: "configured" } : null;
    const props = resolveComponentProps(board);
    const maxA = Number(props.maxCurrentA);
    const limitMa = Number.isFinite(maxA) && maxA > 0 ? Math.round(maxA * 1000) : 2000;
    return { id: "output", label: pin.label || "VOUT", limitMa, limitBasis: Number.isFinite(maxA) && maxA > 0 ? "configured" : "estimate" };
  }
  if (board.kind === "battery") {
    const { voltageLabel, limitMa } = estimateBatteryMaxMa(board);
    return { id: "output", label: voltageLabel, limitMa, limitBasis: Number(resolveComponentProps(board).maxCurrentMa) > 0 ? "configured" : "estimate" };
  }
  if (board.kind === "regulator") {
    const props = resolveComponentProps(board);
    const maxMa = Number(props.maxCurrentMa);
    const limitMa = Number.isFinite(maxMa) && maxMa > 0 ? Math.round(maxMa) : 800;
    if (/out/i.test(pin.id) || /out/i.test(pin.label)) {
      return { id: "output", label: pin.label || "OUT", limitMa, limitBasis: Number.isFinite(maxMa) && maxMa > 0 ? "configured" : "estimate" };
    }
    return null;
  }
  if (board.kind === "mcu") {
    const db = getBoardDatabaseEntry(board.template);
    const limits = db?.electrical?.railOutputMaxMa;
    const usbActive = isMcuUsbActiveForBudget(diagram, board, options);
    if (pin.role === "power_3v3") {
      return { id: "3v3", label: "3.3V", limitMa: limits?.["3v3"] ?? 300,
        limitBasis: limits?.["3v3"] === undefined ? "estimate" : db?.electrical?.ratingBasis ?? "documented" };
    }
    if (pin.role === "power_5v" && usbActive) {
      return { id: "5v", label: "5V (USB)", limitMa: limits?.["5v"] ?? 500,
        limitBasis: limits?.["5v"] === undefined ? "estimate" : db?.electrical?.ratingBasis ?? "documented" };
    }
  }
  return null;
}

/**
 * Computes a planning budget, retaining the basis of limits and identifying unspecified part draw.
 */
export function computePowerBudget(
  diagram: NormalizedDiagram,
  options?: PowerBudgetOptions,
): PowerBudgetReport {
  let totalTypicalMa = 0;
  let totalPeakMa = 0;
  const activeSources: ActivePowerSourceSummary[] = [];
  const unknownLoads: UnknownPowerLoad[] = [];
  let hasEstimatedDraw = false;

  for (const board of diagram.boards) {
    const draw = getBoardCurrentDraw(board);
    totalTypicalMa += draw.typicalMa;
    totalPeakMa += draw.peakMa;
    if (!draw.known) unknownLoads.push({ boardId: board.id, boardName: board.name });
    if (draw.ratingBasis === "estimate" && (draw.typicalMa > 0 || draw.peakMa > 0)) hasEstimatedDraw = true;

    const customSources = getPartPowerSources(board).filter(source => source.enabled !== false);
    if (getPartDefinition(board)?.power?.sources) {
      const listed = new Set<string>();
      for (const source of customSources) {
        const id = source.railId === undefined ? `pin:${source.pinId}` : `rail:${source.railId}`;
        if (listed.has(id)) continue;
        listed.add(id);
        activeSources.push({ boardId: board.id, name: source.label ? `${board.name} · ${source.label}` : board.name,
        kind: "custom", sourcePinId: source.pinId, voltageLabel: `${source.voltageV}V`, maxMa: source.maxCurrentMa, limitBasis: "configured" });
      }
    } else if (getPartSimulation(board) && ["mcu", "psu", "battery", "rail"].includes(board.kind)) {
      // An overriding model must declare its static source ratings through power.sources.
    } else if (isBenchPsu(board)) {
      for (const definition of PSU_CHANNELS) {
        const c = getPsuChannel(board, definition.pinId)!;
        if (c.enabled) activeSources.push({ boardId: board.id, name: `${board.name} · ${c.label}`, kind: "psu", sourcePinId: c.pinId, voltageLabel: `${c.voltageV}V`, maxMa: c.maxCurrentA * 1000, limitBasis: "configured" });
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
        limitBasis: Number.isFinite(maxA) && maxA > 0 ? "configured" : "estimate",
      });
    } else if (board.kind === "battery") {
      const { voltageLabel, limitMa } = estimateBatteryMaxMa(board);
      activeSources.push({
        boardId: board.id,
        name: board.name,
        kind: "battery",
        voltageLabel,
        maxMa: limitMa,
        limitBasis: Number(resolveComponentProps(board).maxCurrentMa) > 0 ? "configured" : "estimate",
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
        limitBasis: db?.electrical?.railOutputMaxMa?.["5v"] === undefined ? "estimate" : db.electrical.ratingBasis ?? "documented",
      });
    }
  }

  const input: SimulationInputState = { powered: true, switchClosed: {}, potPosition: {}, gpioDrive: {}, ...options };
  const graph = buildPowerGraph(diagram, input);
  const isBudgetPin = (pin: NormalizedPin) => isPositivePower(pin) || pin.role === "usb_power" || pin.role === "barrel_power" ||
    getPartPowerSources(diagram.boardMap.get(pin.boardId)!).some(source => source.pinId === pin.id);

  const rails: RailBudgetSummary[] = [];
  const seenSourceRails = new Set<string>();

  for (const srcBoard of diagram.boards) {
    for (const srcPin of srcBoard.pins) {
      if (!isBudgetPin(srcPin)) continue;
      const railInfo = getRailOutputLimitMa(diagram, srcBoard, srcPin, options);
      if (!railInfo) continue;

      const railKey = JSON.stringify([srcBoard.id, railInfo.id]);
      if (seenSourceRails.has(railKey)) continue;

      // Seed BFS with all pins on srcBoard matching this same rail (e.g., 3V3 and 3V3_2)
      const startPins = srcBoard.pins.filter(
        (p) =>
          isBudgetPin(p) &&
          getRailOutputLimitMa(diagram, srcBoard, p, options)?.id === railInfo.id,
      );
      const path = graph.walk(startPins.map(pin => pin.ref));
      const wireIds = path.wireIds;
      const loadBoards = new Map<string, RailLoadEntry>();
      const unknownRailLoads = new Map<string, UnknownPowerLoad>();
      const reachedInputs = new Map<string, Set<string>>();
      let hasExternalHigherSupply = false;
      for (const ref of path.refs) {
        const pin = diagram.pinMap.get(ref)!;
        const board = diagram.boardMap.get(pin.boardId)!;
        if (board.id === srcBoard.id) continue;
        if (srcBoard.kind === "mcu" && (board.kind === "psu" || board.kind === "battery" || getPartPowerSources(board).some(source => source.enabled !== false))) hasExternalHigherSupply = true;
        const inputs = reachedInputs.get(board.id) ?? new Set<string>();
        inputs.add(pin.id);
        reachedInputs.set(board.id, inputs);
        const draw = getBoardCurrentDraw(board, inputs);
        if (!draw.known) unknownRailLoads.set(board.id, { boardId: board.id, boardName: board.name });
        if (draw.typicalMa > 0 || draw.peakMa > 0) loadBoards.set(board.id, { boardId: board.id, boardName: board.name, typicalMa: draw.typicalMa, peakMa: draw.peakMa, ratingBasis: draw.ratingBasis });
      }

      if ((loadBoards.size === 0 && unknownRailLoads.size === 0) || hasExternalHigherSupply) continue;
      seenSourceRails.add(railKey);

      const loads = [...loadBoards.values()];
      const loadTypicalMa = loads.reduce((s, l) => s + l.typicalMa, 0);
      const loadPeakMa = loads.reduce((s, l) => s + l.peakMa, 0);

      rails.push({
        sourceBoardId: srcBoard.id,
        sourceName: srcBoard.name,
        railLabel: railInfo.label,
        railId: railInfo.id,
        limitMa: railInfo.limitMa,
        limitBasis: railInfo.limitBasis,
        loadTypicalMa,
        loadPeakMa,
        loads,
        unknownLoads: [...unknownRailLoads.values()],
        wireIds: [...wireIds],
        overloadedTypical: loadTypicalMa > railInfo.limitMa,
        overloadedPeak: loadPeakMa > railInfo.limitMa,
      });
    }
  }

  const accounting = computePowerAccounting(diagram, input);
  // Retain historical aggregate-mA inventory fields for old clients. They are not
  // system input current; current UI/reporting uses the per-source watt accounts.
  const hasProfiles = diagram.boards.some(board => resolvePowerProfile(board));
  const effectiveRails = hasProfiles ? accounting.sources.filter(source => source.limitMa !== undefined && (source.loadIds.length > 0 || source.typicalMw > 0 || source.peakMw > 0 || !source.complete)).map(source => {
    const board = diagram.boardMap.get(source.boardId), pin = diagram.pinMap.get(source.pinRef);
    const legacy = board && pin && !board.powerProfile ? getRailOutputLimitMa(diagram, board, pin, options) : null;
    return {
    sourceBoardId: source.boardId, sourceName: source.boardName, railLabel: legacy?.label ?? `${source.pinId} (${source.voltageV}V)`, railId: legacy?.id ?? source.id,
    limitMa: source.limitMa ?? 0, limitBasis: source.basis,
    loadTypicalMa: source.typicalMa, loadPeakMa: source.peakMa,
    loads: source.loadIds.flatMap(id => { const load = accounting.loads.find(load => load.id === id); return load && load.status === "connected" ? [{
      boardId: load.boardId, boardName: load.boardName, typicalMa: load.typicalMa ?? 0, peakMa: load.peakMa ?? 0, ratingBasis: load.basis,
    }] : []; }),
    unknownLoads: accounting.unknownLoads.filter(load => source.unknownLoadIds?.includes(load.boardId)).map(load => ({ boardId: load.boardId, boardName: load.boardName })),
    wireIds: source.wireIds ?? [], overloadedTypical: source.limitMa !== undefined && source.typicalMa > source.limitMa,
    overloadedPeak: source.limitMa !== undefined && source.peakMa > source.limitMa,
  }; }) : rails;
  const effectiveSources:ActivePowerSourceSummary[]=hasProfiles?accounting.sources.filter(source=>source.primary).map(source=>{
    const board=diagram.boardMap.get(source.boardId)!;
    const legacy=activeSources.find(row=>row.boardId===board.id&&row.sourcePinId===source.pinId);
    const usb=source.id.endsWith(':profile-usb')||source.id.endsWith(':implicit-usb');
    return {boardId:source.boardId,name:legacy?.name??source.boardName,kind:usb?'usb':legacy?.kind??(board.kind==='battery'?'battery':board.kind==='psu'?'psu':'custom'),sourcePinId:source.pinId,voltageLabel:`${source.voltageV}V${usb?' USB':''}`,maxMa:source.limitMa,limitBasis:source.basis};
  }):activeSources;
  return { totalTypicalMa, totalPeakMa, rails: effectiveRails, activeSources:effectiveSources, unknownLoads, hasEstimatedDraw, accounting };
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
      const estimatedLimit = rail.limitBasis === "estimate";
      const isError = rail.overloadedTypical && !estimatedLimit;
      const limitDescription = estimatedLimit ? `uses a model estimate of ${rail.limitMa} mA for planning; this is not a verified hardware rating`
        : rail.limitBasis === "configured" ? `has a configured limit of ${rail.limitMa} mA`
        : rail.limitBasis === "measured" ? `has a measured limit of ${rail.limitMa} mA under the supplied conditions`
        : `has a documented limit of ${rail.limitMa} mA`;
      issues.push({
        id: `power-budget-${rail.sourceBoardId}-${rail.railId}`,
        ruleId: this.id,
        severity: isError ? "error" : "warning",
        title: `${rail.sourceName} ${rail.railLabel} ${estimatedLimit ? "Power Estimate Exceeded" : "Power Limit Exceeded"}`,
        message: `${rail.sourceName}'s ${rail.railLabel} output ${limitDescription}. Connected loads (${loadSummary}) have a budgeted draw of ${rail.loadTypicalMa} mA typical / ${rail.loadPeakMa} mA peak.${rail.unknownLoads?.length ? ` Unspecified current from ${rail.unknownLoads.map(load => load.boardName).join(", ")} is excluded.` : ""} ${estimatedLimit ? "Verify the board, regulator, USB supply and cable limits before choosing a power source. " : ""}Power high-draw loads from an external PSU or buck converter (sharing GND).`,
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

    const graph = buildFirmwareGraph(diagram);
    const sdaPins = [...diagram.pinMap.values()].filter(pin => pin.role === "i2c_sda" || /^sda$/i.test(pin.id) || /^sda$/i.test(pin.label));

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
      const path = graph.walk([startPin.ref], ref => {
        const pin = diagram.pinMap.get(ref)!;
        return pin.role !== "gnd" && !isPowerRole(pin.role);
      });
      const busBoards = new Set<string>();
      for (const ref of path.refs) { visited.add(ref); busBoards.add(diagram.pinMap.get(ref)!.boardId); }
      const busWireIds = path.wireIds;

      if (busBoards.size < 2) continue;

      const byAddress = new Map<string, Array<{ board: NormalizedBoard; hint?: string }>>();
      for (const bId of busBoards) {
        const b = diagram.boardMap.get(bId);
        if (!b || isPartController(b)) continue;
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
    const graph = buildFirmwareGraph(diagram);
    const isCsPin = (pin: NormalizedPin) => pin.role === "spi_cs" || /^(cs|csb|ss|nss|csn)$/i.test(pin.id) || /^(cs|csb|ss|nss)$/i.test(pin.label);
    for (const controller of diagram.boards.filter(isPartController)) {
      for (const controllerPin of controller.pins) {
        if (controllerPin.role === "gnd" || isPowerRole(controllerPin.role)) continue;
        const path = graph.walk([controllerPin.ref], ref => {
          const pin = diagram.pinMap.get(ref)!;
          return pin.role !== "gnd" && !isPowerRole(pin.role) && (pin.boardId === controller.id || !isPartController(diagram.boardMap.get(pin.boardId)!));
        });
        const devices = new Map<string, NormalizedBoard>();
        for (const ref of path.refs) {
          const pin = diagram.pinMap.get(ref)!;
          const board = diagram.boardMap.get(pin.boardId)!;
          if (board.id !== controller.id && !getPartDefinition(board)?.firmwarePassThrough && isCsPin(pin)) devices.set(board.id, board);
        }
        if (devices.size < 2) continue;
        issues.push({ id: `spi-cs-${controllerPin.ref}`, ruleId: this.id, severity: "error",
          title: `SPI Chip-Select (CS) Pin Conflict on ${controllerPin.label}`,
          message: `${[...devices.values()].map(board => `"${board.name}"`).join(" and ")} both use ${controllerPin.ref} as their SPI Chip Select (CS). Every SPI device on the bus must have its own separate GPIO CS pin so they don't talk over each other.`,
          wireIds: [...path.wireIds], boardIds: [controller.id, ...devices.keys()] });
      }
    }

    return issues;
  },
};

const psuPortVoltageRule: SafetyRule = {
  id: "psu-port-voltage",
  evaluate(diagram) {
    return findSupplyVoltageMismatches(diagram, DEFAULT_SIMULATION_INPUT).map(mismatch => ({
      id: `psu-voltage-${mismatch.key}`, ruleId: this.id, severity: "error" as const, title: "Incompatible supply voltage",
      message: mismatch.message, wireIds: mismatch.wireIds, boardIds: mismatch.boardIds,
    }));
  },
};

const signalDomainVoltageRule:SafetyRule={id:'signal-domain-voltage',evaluate(diagram){return findSignalDomainIssues(diagram,DEFAULT_SIMULATION_INPUT).map(issue=>({id:`signal-domain-${issue.key}`,ruleId:this.id,severity:issue.kind==='overvoltage'||issue.kind==='conflict'?'error' as const:'warning' as const,title:issue.kind==='overvoltage'?'Signal pull-up voltage exceeds host limit':issue.kind==='conflict'?'Conflicting signal-domain supplies':'Signal domain voltage unknown',message:issue.message,wireIds:issue.wireIds,boardIds:issue.boardIds}));}};

export const BUILTIN_SAFETY_RULES: readonly SafetyRule[] = [
  psuPortVoltageRule,
  signalDomainVoltageRule,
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
  uartUnassignedRule,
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
  return [...new Map([...BUILTIN_SAFETY_RULES, ...listComponentDefinitions().flatMap(d => d.safetyRules ?? []), ...CUSTOM_SAFETY_RULES.values()].map(rule => [rule.id, rule])).values()];
}

/**
 * Runs built-in safety rules, registered plugin rules, plus any per-call custom rules.
 * Sorted with errors first, then warnings, then info.
 */
export function runSafetyChecks(
  diagram: NormalizedDiagram,
  extraRules: readonly SafetyRule[] = [],
): SafetyIssue[] {
  const boardRules = diagram.boards.flatMap(board => getPartDefinition(board)?.safetyRules ?? []);
  const allRules = [...new Map([...getSafetyRules(), ...boardRules, ...extraRules].map(rule => [rule.id, rule])).values()];
  const issues: SafetyIssue[] = [];
  for (const rule of allRules) {
    issues.push(...rule.evaluate(diagram));
  }
  for (const board of diagram.boards) issues.push(...(getPartDefinition(board)?.safety?.(board, diagram) ?? []));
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
  fromRef = resolvePinRef(diagram, fromRef)?.ref ?? fromRef;
  toRef = resolvePinRef(diagram, toRef)?.ref ?? toRef;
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

  const existingVoltageIssues = new Set(findSupplyVoltageMismatches(diagram, DEFAULT_SIMULATION_INPUT).map(issue => issue.key));
  const mismatch = findSupplyVoltageMismatches(diagram, DEFAULT_SIMULATION_INPUT, [fromRef, toRef]).find(issue => !existingVoltageIssues.has(issue.key));
  if (mismatch) return { status: "block", ruleId: "psu-port-voltage", title: "Incompatible supply voltage", message: mismatch.message + " Adjust the supply output first." };

  const existingDomains=new Set(findSignalDomainIssues(diagram,DEFAULT_SIMULATION_INPUT).map(issue=>issue.key));
  const domainIssues=findSignalDomainIssues(diagram,DEFAULT_SIMULATION_INPUT,[fromRef,toRef]).filter(issue=>!existingDomains.has(issue.key));
  const unsafeDomain=domainIssues.find(issue=>issue.kind!=='unknown');
  if(unsafeDomain)return{status:'block',ruleId:'signal-domain-voltage',title:'Incompatible signal-domain voltage',message:unsafeDomain.message};
  const unknownDomain=domainIssues.find(issue=>issue.kind==='unknown');

  const references = buildSourceReferences(diagram, DEFAULT_SIMULATION_INPUT, [fromRef, toRef]);

  // 1. Hard-block: Direct Power <-> GND dead short
  if (
    ((isPositivePower(from) || isPartPowerOutput(fromBoard, from.id)) && to.role === "gnd" && !references.isSeriesConnection(from.ref, to.ref)) ||
    ((isPositivePower(to) || isPartPowerOutput(toBoard, to.id)) && from.role === "gnd" && !references.isSeriesConnection(to.ref, from.ref))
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

  // 5. Warn: incompatible declared logic voltage ranges on signal pins
  if (!isPowerRole(from.role) && !isPowerRole(to.role)&&!getPinSignalDomain(fromBoard,from.id)&&!getPinSignalDomain(toBoard,to.id)) {
    const vA = effectiveVoltage(from, fromBoard);
    const vB = effectiveVoltage(to, toBoard);
    if (vA && vB) {
      const mismatch = signalVoltageMismatch(vA, vB);
      if (mismatch) {
        return {
          status: "warn",
          ruleId: "overvoltage-mismatch",
          title: mismatch.title,
          message: `Links ${fromBoard.name} (${vA.raw}) directly to ${toBoard.name} (${vB.raw}). ${mismatch.advice}.`,
        };
      }
    }
  }

  // 6. Warn: UART TX -> TX or RX -> RX
  const conflict = uartConflict(from, to);
  if (conflict) return { status: "warn", ...conflict };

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

  if(unknownDomain)return{status:'warn',ruleId:'signal-domain-voltage',title:'Signal domain voltage unknown',message:unknownDomain.message};
  const notice = unassignedUart(from, to);
  return notice ? { status: "ok", ...notice } : { status: "ok" };
}
