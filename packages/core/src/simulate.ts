import { getPsuChannel, isBenchPsu, PSU_CHANNELS } from "./powerSupply.js";
import {
  inferLedForwardVoltage,
  parseOhmsString,
  resolveComponentProps,
} from "./componentSpecs.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";
import type {
  NormalizedBoard,
  NormalizedDiagram,
  NormalizedPin,
} from "./schema.js";

export type GpioDriveMode = "high" | "low";

export interface SimulationInputState {
  powered: boolean;
  /** Interactive switch/button state keyed by boardId (true = closed / pressed). */
  switchClosed: Record<string, boolean>;
  /** Interactive potentiometer wiper position 0..1 keyed by boardId (default 0.5). */
  potPosition: Record<string, number>;
  /** Manual MCU GPIO logic drive keyed by pinRef ("boardId.pinId"). */
  gpioDrive: Record<string, GpioDriveMode>;
  /** Explicit USB power override per MCU boardId (true = USB plugged in, false = unplugged). */
  mcuUsbPower?: Record<string, boolean>;
  /** When true, MCUs do not auto-supply invisible USB power and must be wired to a visible PSU/Battery/USB Power block. */
  requireExplicitPowerSource?: boolean;
}

export const DEFAULT_SIMULATION_INPUT: SimulationInputState = {
  powered: true,
  switchClosed: {},
  potPosition: {},
  gpioDrive: {},
  mcuUsbPower: {},
};

export interface SimulatedWireState {
  wireId: string;
  /** Magnitude of DC current flowing through this wire in milliamps (mA). */
  currentMa: number;
  /** 1 = flowing from -> to, -1 = flowing to -> from, 0 = negligible (< 0.05 mA). */
  direction: 1 | -1 | 0;
  /** Average voltage of the wire in Volts (relative to its circuit island reference), or null if floating. */
  voltageV: number | null;
  /** True when meaningful current (>= 0.1 mA) is flowing through this wire. */
  energized: boolean;
}

export type SimulatedBoardStatus =
  | "idle"
  | "powered"
  | "lit"
  | "active"
  | "closed"
  | "open"
  | "overcurrent"
  | "burnt"
  | "overvoltage"
  | "reversed"
  | "short";

export interface SimulatedBoardState {
  boardId: string;
  status: SimulatedBoardStatus;
  /** True if component is actively conducting, emitting light, or energized. */
  active: boolean;
  /** 0..1 visual intensity (used for LEDs). */
  brightness?: number;
  /** Current through primary branch in mA. */
  currentMa?: number;
  /** Voltage across primary terminals in Volts. */
  voltageV?: number;
  /** Short human-readable readout (e.g. "14.2 mA", "CLOSED", "SCREEN ON", "COIL ON · NO"). */
  detail?: string;
}

export interface SimulationAlert {
  severity: "error" | "warning";
  boardId?: string;
  message: string;
}

export interface PsuChannelState { voltageV: number; currentMa: number; enabled: boolean; currentLimited: boolean; }

export interface SimulationResult {
  psuChannels?: Record<string, PsuChannelState>;
  powered: boolean;
  pinVoltages: Record<string, number | null>;
  /** Island component ID per pinRef so a 2-probe multimeter knows whether two pins share a circuit. */
  pinIslandIds: Record<string, number>;
  wireStates: Record<string, SimulatedWireState>;
  boardStates: Record<string, SimulatedBoardState>;
  totalCurrentMa: number;
  shortCircuit: boolean;
  alerts: SimulationAlert[];
}

export interface MultimeterReading {
  mode: "voltage" | "continuity";
  redPinRef: string;
  blackPinRef: string;
  voltageV: number | null;
  continuity: boolean;
  isolated: boolean;
  label: string;
}

const WIRE_RESISTANCE_OHMS = 0.1;
const SOURCE_INTERNAL_OHMS = 0.5;
const GPIO_OUTPUT_OHMS = 25;
const OPEN_RESISTANCE_OHMS = 1e8;
const GMIN_SIEMENS = 1e-9;

function readNumericProp(
  board: NormalizedBoard,
  key: string,
  fallback: number,
): number {
  const props = resolveComponentProps(board);
  const raw = props[key];
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function readStringProp(
  board: NormalizedBoard,
  key: string,
  fallback: string,
): string {
  const props = resolveComponentProps(board);
  const raw = props[key];
  return typeof raw === "string" && raw.trim() ? raw.trim() : fallback;
}

function findPinByPattern(
  board: NormalizedBoard,
  pattern: RegExp,
  fallbackIndex?: number,
): NormalizedPin | undefined {
  const found = board.pins.find(
    (p) =>
      pattern.test(p.id) ||
      pattern.test(p.label) ||
      p.aliases.some((a) => pattern.test(a)),
  );
  if (found) return found;
  if (fallbackIndex !== undefined) return board.pins[fallbackIndex];
  return undefined;
}

function getBoardLogicVoltage(board: NormalizedBoard): number {
  if (board.voltage?.min && board.voltage.min > 0) {
    return board.voltage.min;
  }
  return 3.3;
}

/** Returns true if this board is an MCU with a physical USB power port (dev boards = true; bare chips = false). */
export function boardHasUsbPower(board: NormalizedBoard): boolean {
  if (board.kind !== "mcu") return false;
  const db = getBoardDatabaseEntry(board.template);
  if (db?.electrical?.hasUsbPower !== undefined) {
    return db.electrical.hasUsbPower;
  }
  const ident = `${board.template ?? ""} ${board.name}`.toLowerCase();
  if (/\b(pro\s*mini|attiny\d*|atmega\d+p|esp-?01)\b/i.test(ident)) {
    return false;
  }
  return true;
}

/** Finds a 1-cord USB power cable wired from a USB 5V Power block into this MCU's USB port. */
export function findWiredUsbPowerSource(
  diagram: NormalizedDiagram,
  mcuBoard: NormalizedBoard,
): { wireId: string; sourceBoard: NormalizedBoard; sourcePinId: string; fromSourceToMcu: boolean } | null {
  if (mcuBoard.kind !== "mcu") return null;
  for (const w of diagram.wires) {
    const isFromMcu = w.fromBoardId === mcuBoard.id;
    const isToMcu = w.toBoardId === mcuBoard.id;
    if (!isFromMcu && !isToMcu) continue;
    const mcuPin = diagram.pinMap.get(isFromMcu ? w.fromRef : w.toRef);
    const otherPin = diagram.pinMap.get(isFromMcu ? w.toRef : w.fromRef);
    const otherBoard = diagram.boardMap.get(isFromMcu ? w.toBoardId : w.fromBoardId);
    if (!mcuPin || !otherPin || !otherBoard) continue;
    if (
      mcuPin.role === "usb_power" &&
      otherPin.role === "usb_power" &&
      (otherBoard.kind === "psu" || otherBoard.kind === "battery") &&
      (() => { const c = getPsuChannel(otherBoard, otherPin.id); return !c || (c.enabled && c.voltageV > 0 && (!mcuPin.voltage || (c.voltageV >= mcuPin.voltage.min && c.voltageV <= mcuPin.voltage.max))); })()
    ) {
      return {
        wireId: w.id,
        sourceBoard: otherBoard,
        sourcePinId: otherPin.id,
        fromSourceToMcu: !isFromMcu,
      };
    }
  }
  return null;
}

/** Finds a 1-cord coaxial DC barrel power cable wired from a DC Barrel Adapter into this MCU's DC IN jack. */
export function findWiredBarrelPowerSource(
  diagram: NormalizedDiagram,
  mcuBoard: NormalizedBoard,
): { wireId: string; sourceBoard: NormalizedBoard; sourcePinId: string; fromSourceToMcu: boolean } | null {
  if (mcuBoard.kind !== "mcu") return null;
  for (const w of diagram.wires) {
    const isFromMcu = w.fromBoardId === mcuBoard.id;
    const isToMcu = w.toBoardId === mcuBoard.id;
    if (!isFromMcu && !isToMcu) continue;
    const mcuPin = diagram.pinMap.get(isFromMcu ? w.fromRef : w.toRef);
    const otherPin = diagram.pinMap.get(isFromMcu ? w.toRef : w.fromRef);
    const otherBoard = diagram.boardMap.get(isFromMcu ? w.toBoardId : w.fromBoardId);
    if (!mcuPin || !otherPin || !otherBoard) continue;
    if (
      mcuPin.role === "barrel_power" &&
      otherPin.role === "barrel_power" &&
      (otherBoard.kind === "psu" || otherBoard.kind === "battery") &&
      (() => { const c = getPsuChannel(otherBoard, otherPin.id); return !c || (c.enabled && c.voltageV > 0 && (!mcuPin.voltage || (c.voltageV >= mcuPin.voltage.min && c.voltageV <= mcuPin.voltage.max))); })()
    ) {
      return {
        wireId: w.id,
        sourceBoard: otherBoard,
        sourcePinId: otherPin.id,
        fromSourceToMcu: !isFromMcu,
      };
    }
  }
  return null;
}

/** Determines whether an MCU's USB power is active (wired 1-cord USB cable, explicit toggle, or auto default). */
export function isMcuUsbPowered(
  diagram: NormalizedDiagram,
  board: NormalizedBoard,
  input: SimulationInputState,
): boolean {
  if (!boardHasUsbPower(board)) return false;
  if (findWiredUsbPowerSource(diagram, board) !== null) return true;
  if (findWiredBarrelPowerSource(diagram, board) !== null) return true;
  const override = input.mcuUsbPower?.[board.id];
  if (override !== undefined) return override;
  if (input.requireExplicitPowerSource) return false;
  // Auto-detect: if an external PSU or battery is wired directly to this MCU's 5V/VIN pin,
  // let the external supply power it instead of silently adding a parallel USB rail.
  const hasExternalSupply = diagram.wires.some((w) => {
    const isFromMcu = w.fromBoardId === board.id;
    const isToMcu = w.toBoardId === board.id;
    if (!isFromMcu && !isToMcu) return false;
    const mcuPin = diagram.pinMap.get(isFromMcu ? w.fromRef : w.toRef);
    const otherBoard = diagram.boardMap.get(isFromMcu ? w.toBoardId : w.fromBoardId);
    if (!mcuPin || !otherBoard) return false;
    return (
      (otherBoard.kind === "psu" || otherBoard.kind === "battery") &&
      (mcuPin.role === "power_5v" || mcuPin.role === "power_vin" || mcuPin.role === "usb_power" || mcuPin.role === "barrel_power")
    );
  });
  return !hasExternalSupply;
}

/**
 * Solves a dense linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: Float64Array, b: Float64Array, n: number): Float64Array {
  const M = new Float64Array(A);
  const rhs = new Float64Array(b);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col * n + col]!);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row * n + col]!);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }

    if (maxAbs < 1e-15) continue;

    if (pivotRow !== col) {
      for (let k = col; k < n; k++) {
        const tmp = M[col * n + k]!;
        M[col * n + k] = M[pivotRow * n + k]!;
        M[pivotRow * n + k] = tmp;
      }
      const tmpB = rhs[col]!;
      rhs[col] = rhs[pivotRow]!;
      rhs[pivotRow] = tmpB;
    }

    const pivot = M[col * n + col]!;
    for (let row = col + 1; row < n; row++) {
      const factor = M[row * n + col]! / pivot;
      if (factor === 0) continue;
      for (let k = col + 1; k < n; k++) {
        M[row * n + k] = M[row * n + k]! - factor * M[col * n + k]!;
      }
      rhs[row] = rhs[row]! - factor * rhs[col]!;
    }
  }

  const x = new Float64Array(n);
  for (let row = n - 1; row >= 0; row--) {
    let sum = rhs[row]!;
    for (let k = row + 1; k < n; k++) {
      sum -= M[row * n + k]! * x[k]!;
    }
    const diag = M[row * n + row]!;
    x[row] = Math.abs(diag) > 1e-15 ? sum / diag : 0;
  }
  return x;
}

interface FloatingSourceBranch {
  posIdx: number;
  negIdx: number;
  voltageV: number;
  resistanceOhms: number;
  boardId: string;
  /** True for primary energy sources (PSU, Battery, USB MCU) counted toward total bench draw. */
  isPrimarySource: boolean;
}

/**
 * Runs a floating-source DC steady-state nodal simulation on the normalized wiring diagram.
 * Supports series batteries, true missing-common-ground isolation, voltage regulators,
 * multi-LED series chains, active relays (COM->NO), L298N H-bridge outputs, and display/sensor states.
 */
export function simulateDiagram(
  diagram: NormalizedDiagram,
  input: SimulationInputState = DEFAULT_SIMULATION_INPUT,
): SimulationResult {
  const pinVoltages: Record<string, number | null> = {};
  const pinIslandIds: Record<string, number> = {};
  const wireStates: Record<string, SimulatedWireState> = {};
  const boardStates: Record<string, SimulatedBoardState> = {};
  const alerts: SimulationAlert[] = [];

  for (const board of diagram.boards) {
    for (const pin of board.pins) {
      pinVoltages[pin.ref] = null;
      pinIslandIds[pin.ref] = -1;
    }
    boardStates[board.id] = {
      boardId: board.id,
      status: "idle",
      active: false,
    };
  }
  for (const wire of diagram.wires) {
    wireStates[wire.id] = {
      wireId: wire.id,
      currentMa: 0,
      direction: 0,
      voltageV: null,
      energized: false,
    };
  }

  if (!input.powered || diagram.boards.length === 0) {
    return {
      powered: input.powered,
      pinVoltages,
      pinIslandIds,
      wireStates,
      boardStates,
      totalCurrentMa: 0,
      shortCircuit: false,
      alerts,
    };
  }

  const nodeIndexByRef = new Map<string, number>();
  const refByNodeIndex: string[] = [];
  for (const board of diagram.boards) {
    for (const pin of board.pins) {
      nodeIndexByRef.set(pin.ref, refByNodeIndex.length);
      refByNodeIndex.push(pin.ref);
    }
  }

  const N = refByNodeIndex.length;
  if (N === 0) {
    return {
      powered: true,
      pinVoltages,
      pinIslandIds,
      wireStates,
      boardStates,
      totalCurrentMa: 0,
      shortCircuit: false,
      alerts,
    };
  }

  // Helper: find primary GND / negative terminal pin on a board
  const findGndPin = (board: NormalizedBoard): NormalizedPin | undefined =>
    board.pins.find((p) => p.role === "gnd" || /^gnd$|^neg$|^-$|vss/i.test(p.id) || /^gnd$|^-$/i.test(p.label));

  // Build structural connectivity graph to assign EXACTLY ONE reference ground node per isolated island
  // (No global ground shortcut! Series batteries stack cleanly and missing common ground stays truly open.)
  const structAdj: number[][] = Array.from({ length: N }, () => []);
  const addStructEdge = (a: number, b: number) => {
    if (a === b) return;
    structAdj[a]!.push(b);
    structAdj[b]!.push(a);
  };

  for (const wire of diagram.wires) {
    const a = nodeIndexByRef.get(wire.fromRef);
    const b = nodeIndexByRef.get(wire.toRef);
    if (a !== undefined && b !== undefined) addStructEdge(a, b);
    const fp = diagram.pinMap.get(wire.fromRef)!;
    const tp = diagram.pinMap.get(wire.toRef)!;
    if (fp.role === tp.role && (fp.role === "usb_power" || fp.role === "barrel_power")) {
      const fg = findGndPin(diagram.boardMap.get(fp.boardId)!);
      const tg = findGndPin(diagram.boardMap.get(tp.boardId)!);
      if (fg && tg) addStructEdge(nodeIndexByRef.get(fg.ref)!, nodeIndexByRef.get(tg.ref)!);
    }
  }

  const preferredRefPriority = new Int32Array(N); // Higher = better 0V reference anchor
  for (const board of diagram.boards) {
    // Tie all GND pins on the same board together
    const gndPins = board.pins.filter((p) => p.role === "gnd");
    for (let k = 1; k < gndPins.length; k++) {
      addStructEdge(nodeIndexByRef.get(gndPins[0]!.ref)!, nodeIndexByRef.get(gndPins[k]!.ref)!);
    }

    const gndPin = findGndPin(board);
    if (gndPin) {
      const gIdx = nodeIndexByRef.get(gndPin.ref)!;
      if (board.kind === "psu") preferredRefPriority[gIdx] = 100;
      else if (board.kind === "battery") preferredRefPriority[gIdx] = 90;
      else if (board.kind === "mcu") {
        preferredRefPriority[gIdx] = isMcuUsbPowered(diagram, board, input) ? 85 : 50;
      } else {
        preferredRefPriority[gIdx] = 20;
      }
    }

    // Internal structural coupling for 2-terminal sources & passive/active devices
    if (board.kind === "psu" || board.kind === "battery" || board.kind === "regulator") {
      if (gndPin) {
        const gIdx = nodeIndexByRef.get(gndPin.ref)!;
        for (const p of board.pins) {
          addStructEdge(gIdx, nodeIndexByRef.get(p.ref)!);
        }
      }
    } else if (board.kind === "mcu") {
      if (gndPin) {
        const gIdx = nodeIndexByRef.get(gndPin.ref)!;
        for (const p of board.pins) {
          if (
            p.role === "power_3v3" ||
            p.role === "power_5v" ||
            p.role === "power_vin" ||
            input.gpioDrive[p.ref] !== undefined
          ) {
            addStructEdge(gIdx, nodeIndexByRef.get(p.ref)!);
          }
        }
      }
    } else if (board.kind === "rail") {
      // Tie all positive pins together and all GND pins together inside breadboard power rails
      const posPins = board.pins.filter((p) => p.role !== "gnd");
      for (let k = 1; k < posPins.length; k++) {
        addStructEdge(nodeIndexByRef.get(posPins[0]!.ref)!, nodeIndexByRef.get(posPins[k]!.ref)!);
      }
    } else if (
      board.kind === "resistor" ||
      board.kind === "led" ||
      board.kind === "diode" ||
      board.kind === "buzzer" ||
      board.kind === "motor"
    ) {
      if (board.pins.length >= 2) {
        addStructEdge(nodeIndexByRef.get(board.pins[0]!.ref)!, nodeIndexByRef.get(board.pins[1]!.ref)!);
      }
    } else if (board.kind === "potentiometer" && board.pins.length >= 3) {
      const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
      const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
      const c = nodeIndexByRef.get(board.pins[2]!.ref)!;
      addStructEdge(a, b);
      addStructEdge(b, c);
    } else if ((board.kind === "button" || board.kind === "switch") && input.switchClosed[board.id]) {
      if (board.pins.length >= 2) {
        addStructEdge(nodeIndexByRef.get(board.pins[0]!.ref)!, nodeIndexByRef.get(board.pins[1]!.ref)!);
      }
    } else if (board.kind === "mosfet" || board.kind === "transistor") {
      if (board.pins.length >= 3) {
        addStructEdge(nodeIndexByRef.get(board.pins[1]!.ref)!, nodeIndexByRef.get(board.pins[2]!.ref)!);
      }
    } else if (board.template === "songle/relay-1ch-5v") {
      // Relay coil side (VCC/GND/IN) is galvanically isolated from contact side (COM/NO/NC)!
      const vcc = findPinByPattern(board, /^vcc$/i);
      if (vcc && gndPin) addStructEdge(nodeIndexByRef.get(vcc.ref)!, nodeIndexByRef.get(gndPin.ref)!);
      const com = findPinByPattern(board, /^com$/i);
      const no = findPinByPattern(board, /^no$/i);
      const nc = findPinByPattern(board, /^nc$/i);
      if (com && no) addStructEdge(nodeIndexByRef.get(com.ref)!, nodeIndexByRef.get(no.ref)!);
      if (com && nc) addStructEdge(nodeIndexByRef.get(com.ref)!, nodeIndexByRef.get(nc.ref)!);
    } else if (board.template === "st/l298n-motor-driver") {
      if (gndPin) {
        const gIdx = nodeIndexByRef.get(gndPin.ref)!;
        for (const p of board.pins) {
          if (/^(12v|5v|vs|out1|out2|out3|out4)$/i.test(p.id)) {
            addStructEdge(gIdx, nodeIndexByRef.get(p.ref)!);
          }
        }
      }
    } else if (board.template) {
      // Breakout modules couple VCC to GND internally via their load resistance
      const vcc = findPinByPattern(board, /^vcc$|^5v$|^12v$|^3v3$/i);
      if (vcc && gndPin) addStructEdge(nodeIndexByRef.get(vcc.ref)!, nodeIndexByRef.get(gndPin.ref)!);
    }
  }

  // Assign island IDs and pick 1 ground reference anchor per island
  const islandOf = new Int32Array(N).fill(-1);
  const islandAnchors: number[] = [];
  let nextIsland = 0;

  for (let i = 0; i < N; i++) {
    if (islandOf[i] !== -1) continue;
    const comp: number[] = [];
    const q = [i];
    islandOf[i] = nextIsland;
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.push(cur);
      for (const nxt of structAdj[cur]!) {
        if (islandOf[nxt] === -1) {
          islandOf[nxt] = nextIsland;
          q.push(nxt);
        }
      }
    }
    // Choose the single best reference node in this island (for series batteries, pick lowest-potential NEG!)
    let bestNode = comp[0]!;
    let bestScore = -1;
    for (const node of comp) {
      const score = preferredRefPriority[node]!;
      if (score > bestScore) {
        bestScore = score;
        bestNode = node;
      }
    }
    // If multiple batteries are in series, ensure we pick the bottom-most battery's NEG (not wired to another battery's POS)
    if (bestScore === 90) {
      const wiredToBatPos = new Set<number>();
      for (const w of diagram.wires) {
        const fb = diagram.boardMap.get(w.fromBoardId);
        const tb = diagram.boardMap.get(w.toBoardId);
        const fp = diagram.pinMap.get(w.fromRef);
        const tp = diagram.pinMap.get(w.toRef);
        if (fb?.kind === "battery" && fp && fp.role !== "gnd") {
          wiredToBatPos.add(nodeIndexByRef.get(w.toRef)!);
        }
        if (tb?.kind === "battery" && tp && tp.role !== "gnd") {
          wiredToBatPos.add(nodeIndexByRef.get(w.fromRef)!);
        }
      }
      const bottomNeg = comp.find((n) => preferredRefPriority[n] === 90 && !wiredToBatPos.has(n));
      if (bottomNeg !== undefined) bestNode = bottomNeg;
    }

    islandAnchors.push(bestNode);
    nextIsland++;
  }

  for (let i = 0; i < N; i++) {
    pinIslandIds[refByNodeIndex[i]!] = islandOf[i]!;
  }

  // Track primary sources and iterative nonlinear state
  const primarySources: FloatingSourceBranch[] = [];
  const activeSourceNodes = new Set<number>();

  // Collect unconditional primary sources (PSUs, Batteries, 1-cord USB/Barrel power blocks)
  for (const board of diagram.boards) {
    if (
      board.kind === "psu" &&
      board.pins.some((p) => p.role === "usb_power" || p.role === "barrel_power") &&
      !findGndPin(board)
    ) {
      const outV = readNumericProp(board, "outputVoltageV", board.voltage?.min ?? 5);
      const isBarrel = board.pins.some((p) => p.role === "barrel_power");
      boardStates[board.id] = {
        boardId: board.id,
        status: "powered",
        active: true,
        voltageV: outV,
        detail: isBarrel ? `${outV.toFixed(1)}V DC` : `${outV.toFixed(1)}V USB`,
      };
      continue;
    }
    const gndPin = findGndPin(board);
    if (!gndPin) continue;
    const negIdx = nodeIndexByRef.get(gndPin.ref)!;

    if (board.kind === "psu") {
      const outV = readNumericProp(board, "outputVoltageV", board.voltage?.min ?? 5);
      for (const pin of board.pins) {
        if (pin.ref === gndPin.ref || pin.role === "gnd") continue;
        if (
          pin.role === "power_5v" ||
          pin.role === "power_3v3" ||
          pin.role === "power_vin" ||
          pin.role === "power_vcc" ||
          /\+|vout|vcc|3v3|5v/i.test(pin.label)
        ) {
          const channel = getPsuChannel(board, pin.id);
          if (channel && !channel.enabled) continue;
          const pinV = channel?.voltageV ?? pin.voltage?.min ?? (pin.role === "power_3v3" ? 3.3 : outV);
          const posIdx = nodeIndexByRef.get(pin.ref)!;
          primarySources.push({
            posIdx,
            negIdx,
            voltageV: pinV,
            resistanceOhms: SOURCE_INTERNAL_OHMS,
            boardId: board.id,
            isPrimarySource: true,
          });
          activeSourceNodes.add(posIdx);
          activeSourceNodes.add(negIdx);
        }
      }
      boardStates[board.id] = {
        boardId: board.id,
        status: "powered",
        active: true,
        voltageV: outV,
        detail: `${outV.toFixed(1)}V ON`,
      };
    } else if (board.kind === "battery") {
      const nomV = readNumericProp(board, "nominalVoltageV", board.voltage?.min ?? 9);
      for (const pin of board.pins) {
        if (pin.ref === gndPin.ref || pin.role === "gnd") continue;
        const posIdx = nodeIndexByRef.get(pin.ref)!;
        primarySources.push({
          posIdx,
          negIdx,
          voltageV: nomV,
          resistanceOhms: SOURCE_INTERNAL_OHMS,
          boardId: board.id,
          isPrimarySource: true,
        });
        activeSourceNodes.add(posIdx);
        activeSourceNodes.add(negIdx);
      }
      boardStates[board.id] = {
        boardId: board.id,
        status: "powered",
        active: true,
        voltageV: nomV,
        detail: `${nomV.toFixed(1)}V`,
      };
    }
  }

  // Iterative piecewise-linear floating-source DC solver
  const V = new Float64Array(N);
  const MAX_ITERS = 24;
  const G = new Float64Array(N * N);
  const I = new Float64Array(N);

  const stampResistor = (a: number, b: number, rOhms: number) => {
    const g = 1 / Math.max(1e-4, rOhms);
    G[a * N + a] = G[a * N + a]! + g;
    G[b * N + b] = G[b * N + b]! + g;
    G[a * N + b] = G[a * N + b]! - g;
    G[b * N + a] = G[b * N + a]! - g;
  };

  const stampGroundAnchor = (a: number) => {
    const g = 1 / 1e-3;
    G[a * N + a] = G[a * N + a]! + g;
  };

  /** True 2-terminal floating voltage source: V(pos) - V(neg) = vSrc - I * rOhms. */
  const stampFloatingSource = (pos: number, neg: number, vSrc: number, rOhms: number) => {
    const g = 1 / Math.max(1e-3, rOhms);
    G[pos * N + pos] = G[pos * N + pos]! + g;
    G[neg * N + neg] = G[neg * N + neg]! + g;
    G[pos * N + neg] = G[pos * N + neg]! - g;
    G[neg * N + pos] = G[neg * N + pos]! - g;
    I[pos] = I[pos]! + g * vSrc;
    I[neg] = I[neg]! - g * vSrc;
  };

  /** Diode/LED conducting model: Va - Vb = Vf + I * rOn (equivalent to floating source + series R). */
  const stampDiodeOn = (a: number, b: number, vf: number, rOn: number) => {
    stampFloatingSource(a, b, vf, rOn);
  };

  // Track live active-pass adjacency for floating-node reachability
  const adjacency: number[][] = Array.from({ length: N }, () => []);
  const addAdj = (a: number, b: number) => {
    adjacency[a]!.push(b);
    adjacency[b]!.push(a);
  };

  // Dynamic runtime state evaluated each iteration
  const mcuPoweredMap = new Map<string, boolean>();
  const relayEnergizedMap = new Map<string, boolean>();
  const l298nStateMap = new Map<string, { m1: "FWD" | "REV" | "BRAKE" | "OFF"; m2: "FWD" | "REV" | "BRAKE" | "OFF"; vMotor: number }>();
  const mcuUsbSources: FloatingSourceBranch[] = [];

  for (let iter = 0; iter < MAX_ITERS; iter++) {
    const isFinalPass = iter === MAX_ITERS - 1;
    G.fill(0);
    I.fill(0);
    if (isFinalPass) {
      for (let i = 0; i < N; i++) adjacency[i]!.length = 0;
      mcuUsbSources.length = 0;
    }

    for (let i = 0; i < N; i++) {
      G[i * N + i] = GMIN_SIEMENS;
    }

    // 1. Anchor 1 reference node per connected island to 0V
    for (const anchorIdx of islandAnchors) {
      stampGroundAnchor(anchorIdx);
    }

    // 2. Primary floating sources (PSUs, Batteries)
    for (const s of primarySources) {
      stampFloatingSource(s.posIdx, s.negIdx, s.voltageV, s.resistanceOhms);
      if (isFinalPass) addAdj(s.posIdx, s.negIdx);
    }

    // 3. Wires (skip 1-cord USB & DC Barrel power cables since they bundle +V and GND internally)
    for (const wire of diagram.wires) {
      const fp = diagram.pinMap.get(wire.fromRef);
      const tp = diagram.pinMap.get(wire.toRef);
      if (
        (fp?.role === "usb_power" && tp?.role === "usb_power") ||
        (fp?.role === "barrel_power" && tp?.role === "barrel_power")
      ) {
        const fg = findGndPin(diagram.boardMap.get(wire.fromBoardId)!);
        const tg = findGndPin(diagram.boardMap.get(wire.toBoardId)!);
        if (fg && tg) {
          const a = nodeIndexByRef.get(fg.ref)!;
          const b = nodeIndexByRef.get(tg.ref)!;
          stampResistor(a, b, WIRE_RESISTANCE_OHMS);
          if (isFinalPass) addAdj(a, b);
        }
        continue;
      }
      const a = nodeIndexByRef.get(wire.fromRef);
      const b = nodeIndexByRef.get(wire.toRef);
      if (a === undefined || b === undefined) continue;
      stampResistor(a, b, WIRE_RESISTANCE_OHMS);
      if (isFinalPass) addAdj(a, b);
    }

    // 4. Components, Regulators, MCUs, and Active Modules
    for (const board of diagram.boards) {
      // Internal GND ties on multi-GND boards
      const gndPins = board.pins.filter((p) => p.role === "gnd");
      for (let k = 1; k < gndPins.length; k++) {
        const a = nodeIndexByRef.get(gndPins[0]!.ref)!;
        const b = nodeIndexByRef.get(gndPins[k]!.ref)!;
        stampResistor(a, b, WIRE_RESISTANCE_OHMS);
        if (isFinalPass) addAdj(a, b);
      }

      // Breadboard Power Rails: tie positive pins together
      if (board.kind === "rail") {
        const posPins = board.pins.filter((p) => p.role !== "gnd");
        for (let k = 1; k < posPins.length; k++) {
          const a = nodeIndexByRef.get(posPins[0]!.ref)!;
          const b = nodeIndexByRef.get(posPins[k]!.ref)!;
          stampResistor(a, b, WIRE_RESISTANCE_OHMS);
          if (isFinalPass) addAdj(a, b);
        }
        continue;
      }

      // MCUs: explicit USB power OR external 5V/VIN power!
      if (board.kind === "mcu") {
        const gndPin = findGndPin(board);
        if (!gndPin) continue;
        const gIdx = nodeIndexByRef.get(gndPin.ref)!;
        const usbOn = isMcuUsbPowered(diagram, board, input);
        const logicV = getBoardLogicVoltage(board);

        // Check if external 5V or VIN is supplying power when USB is unplugged
        let extPowered = false;
        if (!usbOn) {
          for (const p of board.pins) {
            if (p.role === "power_5v" || p.role === "power_vin") {
              const pIdx = nodeIndexByRef.get(p.ref)!;
              if (V[pIdx]! - V[gIdx]! >= 4.0) {
                extPowered = true;
                break;
              }
            }
          }
        }
        const mcuActive = usbOn || extPowered;
        mcuPoweredMap.set(board.id, mcuActive);

        if (mcuActive) {
          // Draw realistic MCU quiescent current on 5V rail when externally powered
          if (!usbOn && extPowered) {
            const db = getBoardDatabaseEntry(board.template);
            const typMa = db?.electrical?.typicalMa ?? 50;
            const p5 = board.pins.find((p) => p.role === "power_5v" || p.role === "power_vin");
            if (p5) {
              const p5Idx = nodeIndexByRef.get(p5.ref)!;
              const vIn = Math.max(4.5, V[p5Idx]! - V[gIdx]!);
              stampResistor(p5Idx, gIdx, (vIn / (typMa / 1000)));
              if (isFinalPass) addAdj(p5Idx, gIdx);
            }
          }

          for (const pin of board.pins) {
            const idx = nodeIndexByRef.get(pin.ref)!;
            if (pin.role === "power_3v3") {
              stampFloatingSource(idx, gIdx, 3.3, SOURCE_INTERNAL_OHMS);
              if (isFinalPass) {
                addAdj(idx, gIdx);
                activeSourceNodes.add(idx);
                activeSourceNodes.add(gIdx);
                if (usbOn) {
                  mcuUsbSources.push({
                    posIdx: idx,
                    negIdx: gIdx,
                    voltageV: 3.3,
                    resistanceOhms: SOURCE_INTERNAL_OHMS,
                    boardId: board.id,
                    isPrimarySource: true,
                  });
                }
              }
            } else if (pin.role === "power_5v" && usbOn) {
              stampFloatingSource(idx, gIdx, 5.0, SOURCE_INTERNAL_OHMS);
              if (isFinalPass) {
                addAdj(idx, gIdx);
                activeSourceNodes.add(idx);
                activeSourceNodes.add(gIdx);
                mcuUsbSources.push({
                  posIdx: idx,
                  negIdx: gIdx,
                  voltageV: 5.0,
                  resistanceOhms: SOURCE_INTERNAL_OHMS,
                  boardId: board.id,
                  isPrimarySource: true,
                });
              }
            } else if (
              pin.role !== "gnd" &&
              pin.role !== "power_5v" &&
              pin.role !== "power_vin"
            ) {
              const drive = input.gpioDrive[pin.ref];
              if (drive === "high") {
                stampFloatingSource(idx, gIdx, logicV, GPIO_OUTPUT_OHMS);
                if (isFinalPass) {
                  addAdj(idx, gIdx);
                  activeSourceNodes.add(idx);
                  activeSourceNodes.add(gIdx);
                  if (usbOn) {
                    mcuUsbSources.push({
                      posIdx: idx,
                      negIdx: gIdx,
                      voltageV: logicV,
                      resistanceOhms: GPIO_OUTPUT_OHMS,
                      boardId: board.id,
                      isPrimarySource: true,
                    });
                  }
                }
              } else if (drive === "low") {
                stampFloatingSource(idx, gIdx, 0, GPIO_OUTPUT_OHMS);
                if (isFinalPass) {
                  addAdj(idx, gIdx);
                  activeSourceNodes.add(idx);
                  activeSourceNodes.add(gIdx);
                }
              }
            }
          }
        }
        continue;
      }

      // Voltage Regulators (e.g. AMS1117 3.3V, LM7805)
      if (board.kind === "regulator" && board.pins.length >= 3) {
        const inPin = findPinByPattern(board, /^in$|vin/i, 0)!;
        const gndPin = findGndPin(board) ?? board.pins[1]!;
        const outPin = findPinByPattern(board, /^out$|vout/i, 2)!;
        const inIdx = nodeIndexByRef.get(inPin.ref)!;
        const gIdx = nodeIndexByRef.get(gndPin.ref)!;
        const outIdx = nodeIndexByRef.get(outPin.ref)!;
        const outV = readNumericProp(board, "outputVoltageV", 3.3);
        const vIn = V[inIdx]! - V[gIdx]!;

        if (vIn >= outV + 0.5) {
          stampFloatingSource(outIdx, gIdx, outV, SOURCE_INTERNAL_OHMS);
          // Couple regulator load current back to IN pin (linear LDO draws I_load + 5mA quiescent from IN)
          const iOutA = Math.max(0, (outV - (V[outIdx]! - V[gIdx]!)) / SOURCE_INTERNAL_OHMS);
          const iInA = iOutA + 0.005;
          const rEqIn = Math.max(5, vIn / Math.max(0.005, iInA));
          stampResistor(inIdx, gIdx, rEqIn);
          if (isFinalPass) {
            addAdj(outIdx, gIdx);
            addAdj(inIdx, gIdx);
            activeSourceNodes.add(outIdx);
            activeSourceNodes.add(gIdx);
          }
        } else {
          stampResistor(outIdx, gIdx, OPEN_RESISTANCE_OHMS);
        }
        continue;
      }

      // Active Module: 1-Ch 5V Relay (COM switches from NC to NO when coil energized!)
      if (board.template === "songle/relay-1ch-5v") {
        const vccPin = findPinByPattern(board, /^vcc$/i);
        const gndPin = findGndPin(board);
        const inPin = findPinByPattern(board, /^in$/i);
        const comPin = findPinByPattern(board, /^com$/i);
        const noPin = findPinByPattern(board, /^no$/i);
        const ncPin = findPinByPattern(board, /^nc$/i);

        let energized = false;
        if (vccPin && gndPin && inPin) {
          const vccIdx = nodeIndexByRef.get(vccPin.ref)!;
          const gIdx = nodeIndexByRef.get(gndPin.ref)!;
          const inIdx = nodeIndexByRef.get(inPin.ref)!;
          const vSup = V[vccIdx]! - V[gIdx]!;
          const vIn = V[inIdx]! - V[gIdx]!;
          if (vSup >= 3.8 && vIn >= 2.0) {
            energized = true;
            // SRD-05VDC coil ~70 Ohms (~71 mA at 5V)
            stampResistor(vccIdx, gIdx, 70);
          } else if (vSup >= 3.8) {
            // Idle indicator/optocoupler draw (~2 mA)
            stampResistor(vccIdx, gIdx, 2500);
          }
          if (isFinalPass && vSup >= 3.8) addAdj(vccIdx, gIdx);
        }
        relayEnergizedMap.set(board.id, energized);

        if (comPin && noPin && ncPin) {
          const comIdx = nodeIndexByRef.get(comPin.ref)!;
          const noIdx = nodeIndexByRef.get(noPin.ref)!;
          const ncIdx = nodeIndexByRef.get(ncPin.ref)!;
          if (energized) {
            stampResistor(comIdx, noIdx, WIRE_RESISTANCE_OHMS);
            stampResistor(comIdx, ncIdx, OPEN_RESISTANCE_OHMS);
            if (isFinalPass) addAdj(comIdx, noIdx);
          } else {
            stampResistor(comIdx, ncIdx, WIRE_RESISTANCE_OHMS);
            stampResistor(comIdx, noIdx, OPEN_RESISTANCE_OHMS);
            if (isFinalPass) addAdj(comIdx, ncIdx);
          }
        }
        continue;
      }

      // Active Module: L298N Dual H-Bridge Motor Driver
      if (board.template === "st/l298n-motor-driver") {
        const v12Pin = findPinByPattern(board, /^12v$|^vs$/i);
        const v5Pin = findPinByPattern(board, /^5v$/i);
        const gndPin = findGndPin(board);
        const in1 = findPinByPattern(board, /^in1$/i);
        const in2 = findPinByPattern(board, /^in2$/i);
        const in3 = findPinByPattern(board, /^in3$/i);
        const in4 = findPinByPattern(board, /^in4$/i);
        const out1 = findPinByPattern(board, /^out1$/i);
        const out2 = findPinByPattern(board, /^out2$/i);
        const out3 = findPinByPattern(board, /^out3$/i);
        const out4 = findPinByPattern(board, /^out4$/i);

        let m1: "FWD" | "REV" | "BRAKE" | "OFF" = "OFF";
        let m2: "FWD" | "REV" | "BRAKE" | "OFF" = "OFF";
        let vMotor = 0;

        if (gndPin) {
          const gIdx = nodeIndexByRef.get(gndPin.ref)!;
          const v12 = v12Pin ? V[nodeIndexByRef.get(v12Pin.ref)!]! - V[gIdx]! : 0;
          const v5 = v5Pin ? V[nodeIndexByRef.get(v5Pin.ref)!]! - V[gIdx]! : 0;
          vMotor = v12 >= 4.5 ? v12 : v5 >= 4.5 ? v5 : 0;

          if (vMotor >= 4.5) {
            // Quiescent logic current (~36 mA)
            const supPin = v12 >= 4.5 ? v12Pin! : v5Pin!;
            const supIdx = nodeIndexByRef.get(supPin.ref)!;
            stampResistor(supIdx, gIdx, Math.max(50, vMotor / 0.036));
            if (isFinalPass) addAdj(supIdx, gIdx);

            const vDrive = Math.max(1.5, vMotor - 1.4); // Real L298N Darlington drop
            if (in1 && in2 && out1 && out2) {
              const vIn1 = V[nodeIndexByRef.get(in1.ref)!]! - V[gIdx]!;
              const vIn2 = V[nodeIndexByRef.get(in2.ref)!]! - V[gIdx]!;
              const o1 = nodeIndexByRef.get(out1.ref)!;
              const o2 = nodeIndexByRef.get(out2.ref)!;
              if (vIn1 >= 2.0 && vIn2 < 1.0) {
                m1 = "FWD";
                stampFloatingSource(o1, gIdx, vDrive, 1.5);
                stampFloatingSource(o2, gIdx, 0, 1.5);
                if (isFinalPass) { addAdj(o1, gIdx); addAdj(o2, gIdx); activeSourceNodes.add(o1); activeSourceNodes.add(o2); }
              } else if (vIn2 >= 2.0 && vIn1 < 1.0) {
                m1 = "REV";
                stampFloatingSource(o2, gIdx, vDrive, 1.5);
                stampFloatingSource(o1, gIdx, 0, 1.5);
                if (isFinalPass) { addAdj(o1, gIdx); addAdj(o2, gIdx); activeSourceNodes.add(o1); activeSourceNodes.add(o2); }
              } else if (vIn1 >= 2.0 && vIn2 >= 2.0) {
                m1 = "BRAKE";
                stampFloatingSource(o1, gIdx, 0, 1.5);
                stampFloatingSource(o2, gIdx, 0, 1.5);
              }
            }
            if (in3 && in4 && out3 && out4) {
              const vIn3 = V[nodeIndexByRef.get(in3.ref)!]! - V[gIdx]!;
              const vIn4 = V[nodeIndexByRef.get(in4.ref)!]! - V[gIdx]!;
              const o3 = nodeIndexByRef.get(out3.ref)!;
              const o4 = nodeIndexByRef.get(out4.ref)!;
              if (vIn3 >= 2.0 && vIn4 < 1.0) {
                m2 = "FWD";
                stampFloatingSource(o3, gIdx, vDrive, 1.5);
                stampFloatingSource(o4, gIdx, 0, 1.5);
                if (isFinalPass) { addAdj(o3, gIdx); addAdj(o4, gIdx); activeSourceNodes.add(o3); activeSourceNodes.add(o4); }
              } else if (vIn4 >= 2.0 && vIn3 < 1.0) {
                m2 = "REV";
                stampFloatingSource(o4, gIdx, vDrive, 1.5);
                stampFloatingSource(o3, gIdx, 0, 1.5);
                if (isFinalPass) { addAdj(o3, gIdx); addAdj(o4, gIdx); activeSourceNodes.add(o3); activeSourceNodes.add(o4); }
              } else if (vIn3 >= 2.0 && vIn4 >= 2.0) {
                m2 = "BRAKE";
              }
            }
          }
        }
        l298nStateMap.set(board.id, { m1, m2, vMotor });
        continue;
      }

      // Passive / Active Breakout Modules (OLED, TFT, BME280, MPU-6050, HC-SR04): realistic datasheet load
      const dbEntry = getBoardDatabaseEntry(board.template);
      if (dbEntry?.electrical && board.kind !== "mcu") {
        const vccPin = findPinByPattern(board, /^vcc$|^3v3$|^5v$/i);
        const gndPin = findGndPin(board);
        if (vccPin && gndPin) {
          const vIdx = nodeIndexByRef.get(vccPin.ref)!;
          const gIdx = nodeIndexByRef.get(gndPin.ref)!;
          const vSup = V[vIdx]! - V[gIdx]!;
          if (vSup >= 2.5) {
            const typA = Math.max(0.001, dbEntry.electrical.typicalMa / 1000);
            stampResistor(vIdx, gIdx, vSup / typA);
            if (isFinalPass) addAdj(vIdx, gIdx);
          }
        }
        continue;
      }

      // Discrete Components
      if (board.kind === "resistor" && board.pins.length >= 2) {
        const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
        const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
        const ohms = readNumericProp(
          board,
          "resistanceOhms",
          parseOhmsString(board.value) ?? 220,
        );
        stampResistor(a, b, Math.max(0.1, ohms));
        if (isFinalPass) addAdj(a, b);
      } else if (board.kind === "potentiometer" && board.pins.length >= 3) {
        const wiperPin = findPinByPattern(board, /wiper|^w$|mid|out|^2$/i, 1)!;
        const ends = board.pins.filter((p) => p.ref !== wiperPin.ref);
        if (ends.length >= 2) {
          const a = nodeIndexByRef.get(ends[0]!.ref)!;
          const w = nodeIndexByRef.get(wiperPin.ref)!;
          const b = nodeIndexByRef.get(ends[1]!.ref)!;
          const totalOhms = readNumericProp(
            board,
            "resistanceOhms",
            parseOhmsString(board.value) ?? 10_000,
          );
          const pos = Math.max(0, Math.min(1, input.potPosition[board.id] ?? 0.5));
          const rTop = Math.max(1, totalOhms * (1 - pos));
          const rBot = Math.max(1, totalOhms * pos);
          stampResistor(a, w, rTop);
          stampResistor(w, b, rBot);
          if (isFinalPass) {
            addAdj(a, w);
            addAdj(w, b);
          }
        }
      } else if (board.kind === "button" || board.kind === "switch") {
        const closed = Boolean(input.switchClosed[board.id]);
        if (board.pins.length === 3) {
          const com = findPinByPattern(board, /com|^c$|^2$/i, 1)!;
          const noPin = findPinByPattern(board, /^no$|^1$/i, 0)!;
          const ncPin = findPinByPattern(board, /^nc$|^3$/i, 2)!;
          const cIdx = nodeIndexByRef.get(com.ref)!;
          const target = closed ? noPin : ncPin;
          const tIdx = nodeIndexByRef.get(target.ref)!;
          stampResistor(cIdx, tIdx, WIRE_RESISTANCE_OHMS);
          if (isFinalPass) addAdj(cIdx, tIdx);
        } else if (board.pins.length >= 2) {
          const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
          const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
          if (closed) {
            stampResistor(a, b, WIRE_RESISTANCE_OHMS);
            if (isFinalPass) addAdj(a, b);
          } else {
            stampResistor(a, b, OPEN_RESISTANCE_OHMS);
          }
        }
      } else if (board.kind === "led" && board.pins.length >= 2) {
        const anodePin = findPinByPattern(board, /anode|^a$|\+|pos/i, 0)!;
        const cathodePin =
          board.pins.find((p) => p.ref !== anodePin.ref) ?? board.pins[1]!;
        const a = nodeIndexByRef.get(anodePin.ref)!;
        const b = nodeIndexByRef.get(cathodePin.ref)!;
        const color = readStringProp(board, "color", board.value ?? "red");
        const vf = readNumericProp(
          board,
          "forwardVoltageV",
          inferLedForwardVoltage(color),
        );
        const vDiff = V[a]! - V[b]!;
        // Iter 0 starts open (1e8 Ohms) so series LEDs split voltage symmetrically before turning on!
        if (iter > 0 && vDiff >= vf - 0.08) {
          stampDiodeOn(a, b, vf, 15);
          if (isFinalPass) addAdj(a, b);
        } else {
          stampResistor(a, b, OPEN_RESISTANCE_OHMS);
        }
      } else if (board.kind === "diode" && board.pins.length >= 2) {
        const anodePin = findPinByPattern(board, /anode|^a$|\+/i, 0)!;
        const cathodePin =
          board.pins.find((p) => p.ref !== anodePin.ref) ?? board.pins[1]!;
        const a = nodeIndexByRef.get(anodePin.ref)!;
        const b = nodeIndexByRef.get(cathodePin.ref)!;
        const vf = readNumericProp(board, "forwardVoltageV", 0.7);
        const vDiff = V[a]! - V[b]!;
        if (iter > 0 && vDiff >= vf - 0.08) {
          stampDiodeOn(a, b, vf, 5);
          if (isFinalPass) addAdj(a, b);
        } else {
          stampResistor(a, b, OPEN_RESISTANCE_OHMS);
        }
      } else if (board.kind === "mosfet" && board.pins.length >= 3) {
        const gPin = findPinByPattern(board, /gate|^g$/i, 0)!;
        const dPin = findPinByPattern(board, /drain|^d$/i, 1)!;
        const sPin = findPinByPattern(board, /source|^s$/i, 2)!;
        const gIdx = nodeIndexByRef.get(gPin.ref)!;
        const dIdx = nodeIndexByRef.get(dPin.ref)!;
        const sIdx = nodeIndexByRef.get(sPin.ref)!;
        const vth = readNumericProp(board, "vgsThresholdV", 2.0);
        const rdsOn = Math.max(0.2, readNumericProp(board, "rdsOnOhms", 0.5));
        const vgs = V[gIdx]! - V[sIdx]!;
        if (iter > 0 && vgs >= vth) {
          stampResistor(dIdx, sIdx, rdsOn);
          if (isFinalPass) addAdj(dIdx, sIdx);
        } else {
          stampResistor(dIdx, sIdx, OPEN_RESISTANCE_OHMS);
        }
      } else if (board.kind === "transistor" && board.pins.length >= 3) {
        const bPin = findPinByPattern(board, /base|^b$/i, 0)!;
        const cPin = findPinByPattern(board, /collector|^c$/i, 1)!;
        const ePin = findPinByPattern(board, /emitter|^e$/i, 2)!;
        const bIdx = nodeIndexByRef.get(bPin.ref)!;
        const cIdx = nodeIndexByRef.get(cPin.ref)!;
        const eIdx = nodeIndexByRef.get(ePin.ref)!;
        const vbe = V[bIdx]! - V[eIdx]!;
        if (iter > 0 && vbe >= 0.65) {
          stampDiodeOn(bIdx, eIdx, 0.7, 100);
          stampResistor(cIdx, eIdx, 2.0);
          if (isFinalPass) {
            addAdj(bIdx, eIdx);
            addAdj(cIdx, eIdx);
          }
        } else {
          stampResistor(bIdx, eIdx, OPEN_RESISTANCE_OHMS);
          stampResistor(cIdx, eIdx, OPEN_RESISTANCE_OHMS);
        }
      } else if (
        (board.kind === "buzzer" || board.kind === "motor") &&
        board.pins.length >= 2
      ) {
        const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
        const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
        const loadOhms = board.kind === "motor" ? 20 : 50;
        stampResistor(a, b, loadOhms);
        if (isFinalPass) addAdj(a, b);
      }
    }

    const nextV = solveLinearSystem(G, I, N);

    // Iteration 0 takes full step to symmetrically establish initial node voltages (critical for series LEDs!)
    let maxDelta = 0;
    for (let i = 0; i < N; i++) {
      const blended =
        iter === 0 || iter >= MAX_ITERS - 2
          ? nextV[i]!
          : 0.65 * nextV[i]! + 0.35 * V[i]!;
      const delta = Math.abs(blended - V[i]!);
      if (delta > maxDelta) maxDelta = delta;
      V[i] = blended;
    }

    if (maxDelta < 1e-4 && iter >= 4 && iter < MAX_ITERS - 1) {
      iter = MAX_ITERS - 2;
    }
  }

  // BFS from active source terminals to identify truly driven (non-floating) nodes
  const drivenNodes = new Set<number>();
  const queue: number[] = [];
  for (const idx of activeSourceNodes) {
    if (!drivenNodes.has(idx)) {
      drivenNodes.add(idx);
      queue.push(idx);
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of adjacency[cur]!) {
      if (!drivenNodes.has(next)) {
        drivenNodes.add(next);
        queue.push(next);
      }
    }
  }

  // Populate pin voltages
  for (let i = 0; i < N; i++) {
    const ref = refByNodeIndex[i]!;
    pinVoltages[ref] = drivenNodes.has(i) ? Number(V[i]!.toFixed(3)) : null;
  }

  // Populate wire currents and directions
  for (const wire of diagram.wires) {
    const a = nodeIndexByRef.get(wire.fromRef);
    const b = nodeIndexByRef.get(wire.toRef);
    if (a === undefined || b === undefined) continue;
    const driven = drivenNodes.has(a) && drivenNodes.has(b);
    const va = V[a]!;
    const vb = V[b]!;
    const currentAmps = driven ? (va - vb) / WIRE_RESISTANCE_OHMS : 0;
    const currentMa = Math.abs(currentAmps) * 1000;
    const direction: 1 | -1 | 0 =
      currentMa < 0.05 ? 0 : currentAmps > 0 ? 1 : -1;
    wireStates[wire.id] = {
      wireId: wire.id,
      currentMa: Number(currentMa.toFixed(2)),
      direction,
      voltageV: driven ? Number(((va + vb) / 2).toFixed(2)) : null,
      energized: currentMa >= 0.1,
    };
  }

  // Compute total bench supply current & short-circuit detection across primary sources
  let totalCurrentMa = 0;
  let shortCircuit = false;
  const allPrimary = [...primarySources, ...mcuUsbSources];
  const countedBoards = new Set<string>();
  const mcuDrawById = new Map<string, number>();
  for (const s of allPrimary) {
    if (s.voltageV <= 0) continue;
    const vTerm = V[s.posIdx]! - V[s.negIdx]!;
    const iAmps = (s.voltageV - vTerm) / s.resistanceOhms;
    const iMa = Math.max(0, iAmps * 1000);
    // Avoid double-counting series batteries' shared current (only add positive supply draw)
    totalCurrentMa += iMa;
    mcuDrawById.set(s.boardId, (mcuDrawById.get(s.boardId) ?? 0) + iMa);
    if (iMa > 2000 && !countedBoards.has(s.boardId)) {
      countedBoards.add(s.boardId);
      shortCircuit = true;
      const b = diagram.boardMap.get(s.boardId);
      alerts.push({
        severity: "error",
        boardId: s.boardId,
        message: `Short circuit on ${b?.name ?? s.boardId} (${(iMa / 1000).toFixed(1)}A draw)!`,
      });
    }
  }

  // Animate 1-cord USB and DC Barrel power cables flowing into MCU ports
  for (const board of diagram.boards) {
    if (board.kind !== "mcu") continue;
    const usbLink = findWiredUsbPowerSource(diagram, board);
    const barrelLink = findWiredBarrelPowerSource(diagram, board);
    const activeLink = usbLink ?? barrelLink;
    if (!activeLink) continue;
    // A visible bench channel also supplies the dev board's own electronics.
    const idleMa = isBenchPsu(activeLink.sourceBoard) ? getBoardDatabaseEntry(board.template)?.electrical?.typicalMa ?? 0 : 0;
    const drawMa = (mcuDrawById.get(board.id) ?? 0) + idleMa;
    mcuDrawById.set(board.id, drawMa);
    totalCurrentMa += idleMa;
    const outV = getPsuChannel(activeLink.sourceBoard, activeLink.sourcePinId)?.voltageV ?? readNumericProp(activeLink.sourceBoard, "outputVoltageV", barrelLink ? 9 : 5);
    wireStates[activeLink.wireId] = {
      wireId: activeLink.wireId,
      currentMa: Number(drawMa.toFixed(2)),
      direction: drawMa >= 0.1 ? (activeLink.fromSourceToMcu ? 1 : -1) : 0,
      voltageV: outV,
      energized: drawMa >= 0.1,
    };
  }

  // Per-channel readouts and independent electronic overload trips.
  const psuChannels: Record<string, PsuChannelState> = {};
  const trips: Array<{ boardId: string; channelId: string; pinId: string; maxCurrentA: number }> = [];
  for (const board of diagram.boards) {
    if (!isBenchPsu(board)) continue;
    for (const definition of PSU_CHANNELS) {
      const c = getPsuChannel(board, definition.pinId)!;
      const ref = `${board.id}.${definition.pinId}`;
      let currentMa = 0;
      if (definition.id === "dc") {
        for (const source of primarySources) {
          if (source.boardId === board.id && refByNodeIndex[source.posIdx] === ref) {
            currentMa += Math.max(0, (source.voltageV - (V[source.posIdx]! - V[source.negIdx]!)) / source.resistanceOhms * 1000);
          }
        }
      } else {
        for (const mcu of diagram.boards) {
          const link: ReturnType<typeof findWiredUsbPowerSource> = findWiredUsbPowerSource(diagram, mcu) ?? findWiredBarrelPowerSource(diagram, mcu);
          if (link?.sourceBoard.id === board.id && link.sourcePinId === definition.pinId) currentMa += mcuDrawById.get(mcu.id) ?? 0;
        }
      }
      psuChannels[ref] = { voltageV: c.enabled ? c.voltageV : 0, currentMa, enabled: c.enabled, currentLimited: false };
      if (c.enabled && currentMa > c.maxCurrentA * 1000 + 0.1) trips.push({ boardId: board.id, channelId: c.id, pinId: c.pinId, maxCurrentA: c.maxCurrentA });
    }
    const channels = PSU_CHANNELS.map((c) => psuChannels[`${board.id}.${c.pinId}`]!);
    const active = channels.some((c) => c.enabled);
    boardStates[board.id] = {
      boardId: board.id, status: active ? "powered" : "idle", active,
      detail: board.props?.masterEnabled === false ? "MASTER OFF" : active ? "3 OUTPUTS" : "OUTPUTS OFF",
      currentMa: channels.reduce((sum, c) => sum + c.currentMa, 0),
    };
  }
  if (trips.length > 0) {
    const boards = diagram.boards.map((board) => {
      const props = { ...board.props };
      for (const trip of trips) if (trip.boardId === board.id) props[`${trip.channelId}Enabled`] = false;
      return trips.some((t) => t.boardId === board.id) ? { ...board, props } : board;
    });
    const protectedResult = simulateDiagram({ ...diagram, boards, boardMap: new Map(boards.map((b) => [b.id, b])) }, input);
    for (const trip of trips) {
      const ref = `${trip.boardId}.${trip.pinId}`;
      protectedResult.psuChannels![ref] = { voltageV: 0, currentMa: 0, enabled: false, currentLimited: true };
      protectedResult.boardStates[trip.boardId]!.status = "overcurrent";
      protectedResult.boardStates[trip.boardId]!.detail = "CHANNEL LIMIT";
      protectedResult.alerts.push({ severity: "warning", boardId: trip.boardId, message: `${trip.channelId.toUpperCase()} output tripped at its ${trip.maxCurrentA}A current limit. Reduce the load or raise the limit.` });
    }
    return protectedResult;
  }

  // Populate per-board live states
  for (const board of diagram.boards) {
    if (board.kind === "mcu") {
      const mcuOn = Boolean(mcuPoweredMap.get(board.id));
      const usbOn = isMcuUsbPowered(diagram, board, input);
      const logicV = getBoardLogicVoltage(board);
      boardStates[board.id] = {
        boardId: board.id,
        status: mcuOn ? "powered" : "idle",
        active: mcuOn,
        voltageV: mcuOn ? logicV : 0,
        detail: mcuOn ? (usbOn ? `${logicV.toFixed(1)}V USB` : `${logicV.toFixed(1)}V EXT`) : "UNPOWERED",
      };
    } else if (board.kind === "regulator" && board.pins.length >= 3) {
      const inPin = findPinByPattern(board, /^in$|vin/i, 0)!;
      const gndPin = findGndPin(board) ?? board.pins[1]!;
      const outPin = findPinByPattern(board, /^out$|vout/i, 2)!;
      const vIn = V[nodeIndexByRef.get(inPin.ref)!]! - V[nodeIndexByRef.get(gndPin.ref)!]!;
      const vOut = V[nodeIndexByRef.get(outPin.ref)!]! - V[nodeIndexByRef.get(gndPin.ref)!]!;
      const outV = readNumericProp(board, "outputVoltageV", 3.3);
      const active = vIn >= outV + 0.5 && drivenNodes.has(nodeIndexByRef.get(inPin.ref)!);
      boardStates[board.id] = {
        boardId: board.id,
        status: active ? "powered" : "idle",
        active,
        voltageV: active ? Number(vOut.toFixed(2)) : 0,
        detail: active ? `REG ${vOut.toFixed(2)}V` : "NO IN",
      };
    } else if (board.template === "songle/relay-1ch-5v") {
      const energized = Boolean(relayEnergizedMap.get(board.id));
      boardStates[board.id] = {
        boardId: board.id,
        status: energized ? "active" : "idle",
        active: energized,
        currentMa: energized ? 71.4 : 2,
        detail: energized ? "COIL ON · NO" : "IDLE · NC",
      };
    } else if (board.template === "st/l298n-motor-driver") {
      const st = l298nStateMap.get(board.id);
      const powered = Boolean(st && st.vMotor >= 4.5);
      const active = Boolean(st && (st.m1 === "FWD" || st.m1 === "REV" || st.m2 === "FWD" || st.m2 === "REV"));
      const parts: string[] = [];
      if (st && st.m1 !== "OFF") parts.push(`M1 ${st.m1}`);
      if (st && st.m2 !== "OFF") parts.push(`M2 ${st.m2}`);
      boardStates[board.id] = {
        boardId: board.id,
        status: active ? "active" : powered ? "powered" : "idle",
        active: powered,
        voltageV: st ? Number(st.vMotor.toFixed(1)) : 0,
        detail: parts.length > 0 ? parts.join(" · ") : powered ? `${st!.vMotor.toFixed(1)}V READY` : "OFF",
      };
    } else if (board.template && getBoardDatabaseEntry(board.template)?.electrical) {
      const db = getBoardDatabaseEntry(board.template)!;
      const vccPin = findPinByPattern(board, /^vcc$|^3v3$|^5v$/i);
      const gndPin = findGndPin(board);
      if (vccPin && gndPin) {
        const vIdx = nodeIndexByRef.get(vccPin.ref)!;
        const gIdx = nodeIndexByRef.get(gndPin.ref)!;
        const driven = drivenNodes.has(vIdx) && drivenNodes.has(gIdx);
        const vSup = driven ? V[vIdx]! - V[gIdx]! : 0;
        const maxSafeV = board.voltage?.max ? board.voltage.max + 0.4 : 5.5;
        if (driven && vSup > maxSafeV) {
          boardStates[board.id] = {
            boardId: board.id,
            status: "overvoltage",
            active: true,
            voltageV: Number(vSup.toFixed(2)),
            detail: `OVERVOLT ${vSup.toFixed(1)}V!`,
          };
          alerts.push({
            severity: "error",
            boardId: board.id,
            message: `${board.name} is receiving ${vSup.toFixed(1)}V (max ${board.voltage?.raw ?? "3.3V"})!`,
          });
        } else if (driven && vSup >= 2.5) {
          boardStates[board.id] = {
            boardId: board.id,
            status: board.kind === "display" ? "active" : "powered",
            active: true,
            currentMa: db.electrical!.typicalMa,
            voltageV: Number(vSup.toFixed(2)),
            detail:
              board.kind === "display"
                ? `SCREEN ON · ${db.electrical!.typicalMa} mA`
                : `READY · ${vSup.toFixed(1)}V`,
          };
        } else {
          boardStates[board.id] = {
            boardId: board.id,
            status: "idle",
            active: false,
            detail: "UNPOWERED",
          };
        }
      }
    } else if (board.kind === "led" && board.pins.length >= 2) {
      const anodePin = findPinByPattern(board, /anode|^a$|\+|pos/i, 0)!;
      const cathodePin =
        board.pins.find((p) => p.ref !== anodePin.ref) ?? board.pins[1]!;
      const a = nodeIndexByRef.get(anodePin.ref)!;
      const b = nodeIndexByRef.get(cathodePin.ref)!;
      const driven = drivenNodes.has(a) && drivenNodes.has(b);
      const color = readStringProp(board, "color", board.value ?? "red");
      const vf = readNumericProp(
        board,
        "forwardVoltageV",
        inferLedForwardVoltage(color),
      );
      const maxMa = readNumericProp(board, "maxCurrentMa", 20);
      const vDiff = driven ? V[a]! - V[b]! : 0;
      const currentMa =
        driven && vDiff >= vf - 0.08 ? Math.max(0, ((vDiff - vf) / 15) * 1000) : 0;

      if (driven && vDiff < -0.5) {
        boardStates[board.id] = {
          boardId: board.id,
          status: "reversed",
          active: false,
          brightness: 0,
          currentMa: 0,
          voltageV: Number(vDiff.toFixed(2)),
          detail: "REVERSED",
        };
      } else if (currentMa > maxMa * 1.5) {
        boardStates[board.id] = {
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
      } else if (currentMa > maxMa) {
        boardStates[board.id] = {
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
      } else if (currentMa >= 0.4) {
        const ratio = Math.min(1, currentMa / maxMa);
        boardStates[board.id] = {
          boardId: board.id,
          status: "lit",
          active: true,
          brightness: Math.max(0.2, Math.pow(ratio, 0.65)),
          currentMa: Number(currentMa.toFixed(1)),
          voltageV: Number(vDiff.toFixed(2)),
          detail: `${currentMa.toFixed(1)} mA`,
        };
      } else {
        boardStates[board.id] = {
          boardId: board.id,
          status: "idle",
          active: false,
          brightness: 0,
          currentMa: 0,
          voltageV: Number(vDiff.toFixed(2)),
          detail: "OFF",
        };
      }
    } else if (board.kind === "button" || board.kind === "switch") {
      const closed = Boolean(input.switchClosed[board.id]);
      boardStates[board.id] = {
        boardId: board.id,
        status: closed ? "closed" : "open",
        active: closed,
        detail: closed ? "CLOSED" : "OPEN",
      };
    } else if (board.kind === "potentiometer") {
      const pos = Math.max(0, Math.min(1, input.potPosition[board.id] ?? 0.5));
      const wiperPin = findPinByPattern(board, /wiper|^w$|mid|out|^2$/i, 1);
      const vWiper = wiperPin ? (pinVoltages[wiperPin.ref] ?? null) : null;
      boardStates[board.id] = {
        boardId: board.id,
        status: "active",
        active: vWiper !== null,
        voltageV: vWiper ?? undefined,
        detail:
          vWiper !== null
            ? `${Math.round(pos * 100)}% · ${vWiper.toFixed(2)}V`
            : `${Math.round(pos * 100)}%`,
      };
    } else if (board.kind === "resistor" && board.pins.length >= 2) {
      const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
      const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
      const driven = drivenNodes.has(a) && drivenNodes.has(b);
      const ohms = readNumericProp(
        board,
        "resistanceOhms",
        parseOhmsString(board.value) ?? 220,
      );
      const vDrop = driven ? Math.abs(V[a]! - V[b]!) : 0;
      const iMa = (vDrop / Math.max(0.1, ohms)) * 1000;
      boardStates[board.id] = {
        boardId: board.id,
        status: iMa >= 0.1 ? "active" : "idle",
        active: iMa >= 0.1,
        currentMa: Number(iMa.toFixed(1)),
        voltageV: Number(vDrop.toFixed(2)),
        detail: iMa >= 0.1 ? `${iMa.toFixed(1)} mA` : undefined,
      };
    } else if (board.kind === "capacitor" && board.pins.length >= 2) {
      const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
      const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
      const driven = drivenNodes.has(a) && drivenNodes.has(b);
      const vDiff = driven ? V[a]! - V[b]! : 0;
      const ratedV = readNumericProp(board, "ratedVoltageV", 16);
      const capType = readStringProp(board, "capType", "electrolytic");
      if (driven && Math.abs(vDiff) > ratedV) {
        boardStates[board.id] = {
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
      } else if (driven && capType === "electrolytic" && vDiff < -0.5) {
        boardStates[board.id] = {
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
      } else {
        boardStates[board.id] = {
          boardId: board.id,
          status: driven && Math.abs(vDiff) > 0.1 ? "powered" : "idle",
          active: driven && Math.abs(vDiff) > 0.1,
          voltageV: Number(vDiff.toFixed(2)),
          detail: driven ? `${Math.abs(vDiff).toFixed(2)}V` : undefined,
        };
      }
    } else if (board.kind === "mosfet" && board.pins.length >= 3) {
      const gPin = findPinByPattern(board, /gate|^g$/i, 0)!;
      const sPin = findPinByPattern(board, /source|^s$/i, 2)!;
      const gIdx = nodeIndexByRef.get(gPin.ref)!;
      const sIdx = nodeIndexByRef.get(sPin.ref)!;
      const driven = drivenNodes.has(gIdx) && drivenNodes.has(sIdx);
      const vth = readNumericProp(board, "vgsThresholdV", 2.0);
      const vgs = driven ? V[gIdx]! - V[sIdx]! : 0;
      const on = vgs >= vth;
      boardStates[board.id] = {
        boardId: board.id,
        status: on ? "closed" : "open",
        active: on,
        voltageV: Number(vgs.toFixed(2)),
        detail: on ? `ON (Vgs ${vgs.toFixed(1)}V)` : "OFF",
      };
    } else if (board.kind === "buzzer" || board.kind === "motor") {
      if (board.pins.length >= 2) {
        const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
        const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
        const driven = drivenNodes.has(a) && drivenNodes.has(b);
        const vDiff = driven ? V[a]! - V[b]! : 0;
        const active =
          board.kind === "buzzer" ? vDiff >= 1.5 : Math.abs(vDiff) >= 1.5;
        boardStates[board.id] = {
          boardId: board.id,
          status: active ? "active" : "idle",
          active,
          voltageV: Number(vDiff.toFixed(2)),
          detail: active
            ? board.kind === "buzzer"
              ? `BEEP ${vDiff.toFixed(1)}V`
              : `SPIN ${Math.abs(vDiff).toFixed(1)}V`
            : "OFF",
        };
      }
    }
  }

  return {
    powered: true,
    pinVoltages,
    pinIslandIds,
    wireStates,
    boardStates,
    psuChannels,
    totalCurrentMa: Number(totalCurrentMa.toFixed(1)),
    shortCircuit,
    alerts,
  };
}

/**
 * 2-Probe Digital Multimeter reading between any two pins:
 * - Power ON: Differential DC Voltage (V_red - V_black), detecting isolated circuit islands.
 * - Power OFF: Continuity beep check (< 50 Ω direct conductive path through wires & closed switches).
 */
export function measureMultimeter(
  diagram: NormalizedDiagram,
  simResult: SimulationResult,
  input: SimulationInputState,
  redPinRef: string,
  blackPinRef: string,
): MultimeterReading {
  if (!simResult.powered) {
    // Continuity test (Power OFF): BFS across wires, multi-GND ties, rails, closed switches, and <50Ω resistors
    const adj = new Map<string, string[]>();
    const link = (a: string, b: string) => {
      const la = adj.get(a) ?? [];
      la.push(b);
      adj.set(a, la);
      const lb = adj.get(b) ?? [];
      lb.push(a);
      adj.set(b, lb);
    };
    for (const w of diagram.wires) link(w.fromRef, w.toRef);
    for (const b of diagram.boards) {
      const gnds = b.pins.filter((p) => p.role === "gnd");
      for (let i = 1; i < gnds.length; i++) link(gnds[0]!.ref, gnds[i]!.ref);
      if (b.kind === "rail") {
        const pos = b.pins.filter((p) => p.role !== "gnd");
        for (let i = 1; i < pos.length; i++) link(pos[0]!.ref, pos[i]!.ref);
      } else if ((b.kind === "button" || b.kind === "switch") && input.switchClosed[b.id] && b.pins.length >= 2) {
        link(b.pins[0]!.ref, b.pins[1]!.ref);
      } else if (b.kind === "resistor" && b.pins.length >= 2) {
        const ohms = readNumericProp(b, "resistanceOhms", parseOhmsString(b.value) ?? 220);
        if (ohms <= 50) link(b.pins[0]!.ref, b.pins[1]!.ref);
      }
    }

    const visited = new Set<string>([redPinRef]);
    const q = [redPinRef];
    let connected = redPinRef === blackPinRef;
    while (q.length > 0 && !connected) {
      const cur = q.shift()!;
      for (const nxt of adj.get(cur) ?? []) {
        if (nxt === blackPinRef) {
          connected = true;
          break;
        }
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }

    return {
      mode: "continuity",
      redPinRef,
      blackPinRef,
      voltageV: null,
      continuity: connected,
      isolated: !connected,
      label: connected ? "BEEP · Continuity" : "OL · Open",
    };
  }

  const vRed = simResult.pinVoltages[redPinRef];
  const vBlack = simResult.pinVoltages[blackPinRef];
  const islRed = simResult.pinIslandIds[redPinRef];
  const islBlack = simResult.pinIslandIds[blackPinRef];

  if (
    vRed === null ||
    vRed === undefined ||
    vBlack === null ||
    vBlack === undefined ||
    islRed !== islBlack
  ) {
    return {
      mode: "voltage",
      redPinRef,
      blackPinRef,
      voltageV: null,
      continuity: false,
      isolated: true,
      label: "OL · Isolated",
    };
  }

  const diff = Number((vRed - vBlack).toFixed(2));
  const sign = diff > 0.005 ? "+" : "";
  return {
    mode: "voltage",
    redPinRef,
    blackPinRef,
    voltageV: diff,
    continuity: false,
    isolated: false,
    label: `${sign}${diff.toFixed(2)} V`,
  };
}
