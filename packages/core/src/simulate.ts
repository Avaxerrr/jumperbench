import { buildContinuityGraph } from "./parts/connectivity.js";
import { findPartPowerCable, getControllerRailConnections, getPartCableReturn, partHasUsbPower, resolvePartPowerSource } from "./parts/power.js";
import { getPartBonds, getPartDefinition, getPartSimulation, hasPartControl, isPartController, isPartGpioPin } from "./parts/registry.js";
import { getPsuChannel, isBenchPsu, PSU_CHANNELS } from "./powerSupply.js";
import { resolveComponentProps } from "./componentSpecs.js";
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
  return partHasUsbPower(board);
}

/** Finds a 1-cord USB power cable wired from a USB 5V Power block into this MCU's USB port. */
export function findWiredUsbPowerSource(
  diagram: NormalizedDiagram,
  mcuBoard: NormalizedBoard,
): { wireId: string; sourceBoard: NormalizedBoard; sourcePinId: string; fromSourceToMcu: boolean } | null {
  return isPartController(mcuBoard) ? findPartPowerCable(diagram, mcuBoard, "usb_power") : null;
}

/** Finds a 1-cord coaxial DC barrel power cable wired from a DC Barrel Adapter into this MCU's DC IN jack. */
export function findWiredBarrelPowerSource(
  diagram: NormalizedDiagram,
  mcuBoard: NormalizedBoard,
): { wireId: string; sourceBoard: NormalizedBoard; sourcePinId: string; fromSourceToMcu: boolean } | null {
  return isPartController(mcuBoard) ? findPartPowerCable(diagram, mcuBoard, "barrel_power") : null;
}

/** Determines whether an MCU's USB power is active (wired 1-cord USB cable, explicit toggle, or auto default). */
export function isMcuUsbPowered(
  diagram: NormalizedDiagram,
  board: NormalizedBoard,
  input: SimulationInputState,
): boolean {
  if (!boardHasUsbPower(board)) return false;
  // Disconnecting simulated USB does not remove an independent barrel supply.
  if (findWiredBarrelPowerSource(diagram, board) !== null) return true;
  const override = input.mcuUsbPower?.[board.id];
  if (override !== undefined) return override;
  if (findWiredUsbPowerSource(diagram, board) !== null) return true;
  if (input.requireExplicitPowerSource) return false;
  // Auto-detect: if an external PSU or battery is wired directly to this MCU's 5V/VIN pin,
  // let the external supply power it instead of silently adding a parallel USB rail.
  const hasExternalSupply = diagram.wires.some((w) => {
    const isFromMcu = w.fromBoardId === board.id;
    const isToMcu = w.toBoardId === board.id;
    if (!isFromMcu && !isToMcu) return false;
    const mcuPin = diagram.pinMap.get(isFromMcu ? w.fromRef : w.toRef);
    const otherBoard = diagram.boardMap.get(isFromMcu ? w.toBoardId : w.fromBoardId);
    const otherPin = diagram.pinMap.get(isFromMcu ? w.toRef : w.fromRef);
    if (!mcuPin || !otherBoard || !otherPin) return false;
    const allowed = getPartDefinition(board)?.power?.inputPins;
    if (allowed && !allowed.includes(mcuPin.id)) return false;
    const source = resolvePartPowerSource(otherBoard, otherPin.id);
    return (
      source !== null &&
      (mcuPin.role === "power_5v" || mcuPin.role === "power_vin" || mcuPin.role === "power_3v3" || mcuPin.role === "usb_power" || mcuPin.role === "barrel_power")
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
  shortCircuitMa?: number;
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
      const fg = getPartCableReturn(diagram.boardMap.get(fp.boardId)!, fp.id);
      const tg = getPartCableReturn(diagram.boardMap.get(tp.boardId)!, tp.id);
      if (fg && tg) addStructEdge(nodeIndexByRef.get(fg.ref)!, nodeIndexByRef.get(tg.ref)!);
    }
  }

  const preferredRefPriority = new Int32Array(N); // Higher = better 0V reference anchor
  for (const board of diagram.boards) {
    const model = getPartSimulation(board);
    if (model) {
      for (const [a, b] of model.connections(board, input)) {
        const ai = nodeIndexByRef.get(board.id + "." + a), bi = nodeIndexByRef.get(board.id + "." + b);
        if (ai === undefined || bi === undefined) throw new Error(`Invalid simulation terminals for ${board.kind}: ${a}, ${b}`);
        addStructEdge(ai, bi);
      }
    }
    // Shared models assume common grounds; explicit models own every internal connection.
    const gndPins = model ? [] : board.pins.filter((p) => p.role === "gnd");
    for (let k = 1; k < gndPins.length; k++) {
      addStructEdge(nodeIndexByRef.get(gndPins[0]!.ref)!, nodeIndexByRef.get(gndPins[k]!.ref)!);
    }

    for (const [a, b] of [...getControllerRailConnections(board), ...getPartBonds(board)]) {
      addStructEdge(nodeIndexByRef.get(`${board.id}.${a}`)!, nodeIndexByRef.get(`${board.id}.${b}`)!);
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

    if (model) continue;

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
            (isPartGpioPin(board, p) && input.gpioDrive[p.ref] !== undefined)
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
    } else if (model) {
      // Family terminal connections were added above.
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

  // Shared sources are replaced when a part supplies its own model.
  for (const board of diagram.boards) {
    if (getPartSimulation(board)) continue;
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
  const modelStates = new Map<string, Record<string, string | number | boolean>>();
  const modelState = (id: string) => { const state = modelStates.get(id) ?? {}; modelStates.set(id, state); return state; };
  const mcuUsbSources: FloatingSourceBranch[] = [];
  const modelSources: FloatingSourceBranch[] = [];

  for (let iter = 0; iter < MAX_ITERS; iter++) {
    const isFinalPass = iter === MAX_ITERS - 1;
    G.fill(0);
    I.fill(0);
    if (isFinalPass) {
      for (let i = 0; i < N; i++) adjacency[i]!.length = 0;
      mcuUsbSources.length = 0;
      modelSources.length = 0;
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
        const fg = getPartCableReturn(diagram.boardMap.get(wire.fromBoardId)!, fp.id);
        const tg = getPartCableReturn(diagram.boardMap.get(wire.toBoardId)!, tp.id);
        if (fg && tg) {
          const a = nodeIndexByRef.get(fg.ref)!;
          const b = nodeIndexByRef.get(tg.ref)!;
          stampResistor(a, b, WIRE_RESISTANCE_OHMS);
          if (isFinalPass) addAdj(a, b);
        }
        // Explicit models use the cable's physical positive conductor as well.
        // Shared legacy USB/barrel blocks retain their virtual regulated source.
        if (!getPartSimulation(diagram.boardMap.get(wire.fromBoardId)!) && !getPartSimulation(diagram.boardMap.get(wire.toBoardId)!)) continue;
      }
      const a = nodeIndexByRef.get(wire.fromRef);
      const b = nodeIndexByRef.get(wire.toRef);
      if (a === undefined || b === undefined) continue;
      stampResistor(a, b, WIRE_RESISTANCE_OHMS);
      if (isFinalPass) addAdj(a, b);
    }

    // 4. Components, Regulators, MCUs, and Active Modules
    for (const board of diagram.boards) {
      const model = getPartSimulation(board);
      // Keep isolated domains separate when a model declares their connectivity.
      const gndPins = model ? [] : board.pins.filter((p) => p.role === "gnd");
      for (let k = 1; k < gndPins.length; k++) {
        const a = nodeIndexByRef.get(gndPins[0]!.ref)!;
        const b = nodeIndexByRef.get(gndPins[k]!.ref)!;
        stampResistor(a, b, WIRE_RESISTANCE_OHMS);
        if (isFinalPass) addAdj(a, b);
      }

      for (const [a, b] of [...getControllerRailConnections(board), ...getPartBonds(board)]) {
        const ai = nodeIndexByRef.get(`${board.id}.${a}`)!, bi = nodeIndexByRef.get(`${board.id}.${b}`)!;
        stampResistor(ai, bi, WIRE_RESISTANCE_OHMS);
        if (isFinalPass) addAdj(ai, bi);
      }

      // Registered models replace shared kind-specific behavior.
      if (model) {
        const index = (id: string) => {
          const found = nodeIndexByRef.get(board.id + "." + id);
          if (found === undefined) throw new Error(`Simulation for ${board.kind} references missing pin ${id}`);
          return found;
        };
        model.stamp({ board, input, state: modelState(board.id), iteration: iter,
          voltage: id => V[index(id)]!,
          findPin: (pattern, fallback) => findPinByPattern(board, pattern, fallback),
          numberProp: (key, fallback) => readNumericProp(board, key, fallback),
          stringProp: (key, fallback) => readStringProp(board, key, fallback),
          resistor: (a, b, ohms, conducting = ohms < OPEN_RESISTANCE_OHMS) => { stampResistor(index(a), index(b), ohms); if (isFinalPass && conducting) addAdj(index(a), index(b)); },
          diode: (a, b, vf, ohms) => { stampDiodeOn(index(a), index(b), vf, ohms); if (isFinalPass) addAdj(index(a), index(b)); },
          source: (a, b, volts, ohms = SOURCE_INTERNAL_OHMS, options = {}) => {
            const config = typeof options === "boolean" ? { driving: options } : options;
            const driving = config.driving !== false;
            if (!Number.isFinite(volts) || !Number.isFinite(ohms) || ohms <= 0 ||
              (config.shortCircuitMa !== undefined && (!Number.isFinite(config.shortCircuitMa) || config.shortCircuitMa <= 0))) {
              throw new Error(`Invalid voltage source in ${board.kind}`);
            }
            const posIdx = index(a), negIdx = index(b);
            stampFloatingSource(posIdx, negIdx, volts, ohms);
            if (isFinalPass && driving) {
              addAdj(posIdx, negIdx); activeSourceNodes.add(posIdx); activeSourceNodes.add(negIdx);
              if (config.primary !== false) modelSources.push({ posIdx, negIdx, voltageV: volts, resistanceOhms: ohms,
                boardId: board.id, isPrimarySource: true, shortCircuitMa: config.shortCircuitMa });
            }
          },
        });
        continue;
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

      // Shared MCU model: USB, external 5V/VIN, or the logic supply rail.
      if (board.kind === "mcu") {
        const gndPin = findGndPin(board);
        if (!gndPin) continue;
        const gIdx = nodeIndexByRef.get(gndPin.ref)!;
        const usbOn = isMcuUsbPowered(diagram, board, input);
        const logicV = getBoardLogicVoltage(board);

        // Detect an externally energized rail; never boost a logic input into 5V.
        let externalInput: NormalizedPin | undefined;
        if (!usbOn) {
          const allowed = getPartDefinition(board)?.power?.inputPins;
          externalInput = [...board.pins.filter(p => p.role === "power_5v" || p.role === "power_vin"), ...board.pins.filter(p => p.role === "power_3v3")].filter(p => !allowed || allowed.includes(p.id)).find(p => {
            const supply = p.role === "power_5v" || p.role === "power_vin" || p.role === "power_3v3";
            const threshold = p.role === "power_3v3" ? logicV * 0.9 : 4.0;
            return supply && V[nodeIndexByRef.get(p.ref)!]! - V[gIdx]! >= threshold;
          });
        }
        const extPowered = externalInput !== undefined;
        const logicPowered = externalInput?.role === "power_3v3";
        const mcuActive = usbOn || extPowered;
        mcuPoweredMap.set(board.id, mcuActive);

        if (mcuActive) {
          // Generic steady-state load estimate on the selected external input rail
          if (!usbOn && extPowered) {
            const db = getBoardDatabaseEntry(board.template);
            const typMa = db?.electrical?.typicalMa ?? 50;
            const p5 = externalInput;
            if (p5) {
              const p5Idx = nodeIndexByRef.get(p5.ref)!;
              const vIn = Math.max(logicPowered ? logicV * 0.9 : 4.5, V[p5Idx]! - V[gIdx]!);
              stampResistor(p5Idx, gIdx, (vIn / (typMa / 1000)));
              if (isFinalPass) addAdj(p5Idx, gIdx);
            }
          }

          for (const pin of board.pins) {
            const idx = nodeIndexByRef.get(pin.ref)!;
            if (pin.role === "power_3v3" && !logicPowered) {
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
              const drive = isPartGpioPin(board, pin) ? input.gpioDrive[pin.ref] : undefined;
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

      // Active Module: 1-Ch 5V Relay (COM switches from NC to NO when coil energized!)

      // Active Module: L298N Dual H-Bridge Motor Driver

      // Passive / Active Breakout Modules (OLED, TFT, BME280, MPU-6050, HC-SR04): realistic datasheet load
      const dbEntry = getBoardDatabaseEntry(board.template);
      if (typeof dbEntry?.electrical?.typicalMa === "number" && board.kind !== "mcu" && !getPartSimulation(board)) {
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
  const allPrimary = [...primarySources, ...mcuUsbSources, ...modelSources];
  const countedBoards = new Set<string>();
  const mcuDrawById = new Map<string, number>();
  const sourceCurrentByPin = new Map<string, number>();
  for (const s of allPrimary) {
    if (s.voltageV === 0) continue;
    const vTerm = V[s.posIdx]! - V[s.negIdx]!;
    const iAmps = (s.voltageV - vTerm) / s.resistanceOhms;
    const iMa = s.voltageV * iAmps > 0 ? Math.abs(iAmps) * 1000 : 0;
    // Avoid double-counting series batteries' shared current (only add positive supply draw)
    totalCurrentMa += iMa;
    const sourceRef = refByNodeIndex[s.posIdx]!;
    sourceCurrentByPin.set(sourceRef, (sourceCurrentByPin.get(sourceRef) ?? 0) + iMa);
    mcuDrawById.set(s.boardId, (mcuDrawById.get(s.boardId) ?? 0) + iMa);
    if (getPartSimulation(diagram.boardMap.get(s.boardId)!) && !getPartSimulation(diagram.boardMap.get(s.boardId)!)?.readout) {
      const current = (boardStates[s.boardId]?.currentMa ?? 0) + iMa;
      boardStates[s.boardId] = { boardId: s.boardId, status: "powered", active: true,
        voltageV: s.voltageV, currentMa: current, detail: `${s.voltageV.toFixed(1)}V · ${current.toFixed(1)} mA` };
    }
    if (iMa > (s.shortCircuitMa ?? 2000) && !countedBoards.has(s.boardId)) {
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
    if (board.kind !== "mcu" || getPartSimulation(board)) continue;
    const usbLink = findWiredUsbPowerSource(diagram, board);
    const barrelLink = findWiredBarrelPowerSource(diagram, board);
    const activeLink = barrelLink ?? (input.mcuUsbPower?.[board.id] === false ? null : usbLink);
    if (!activeLink) continue;
    // A visible bench channel also supplies the dev board's own electronics.
    const idleMa = (isBenchPsu(activeLink.sourceBoard) || getPartDefinition(activeLink.sourceBoard)?.power?.sources) ? getBoardDatabaseEntry(board.template)?.electrical?.typicalMa ?? 0 : 0;
    const drawMa = (mcuDrawById.get(board.id) ?? 0) + idleMa;
    mcuDrawById.set(board.id, drawMa);
    totalCurrentMa += idleMa;
    const outV = resolvePartPowerSource(activeLink.sourceBoard, activeLink.sourcePinId)?.voltageV ?? 0;
    const outputRef = `${activeLink.sourceBoard.id}.${activeLink.sourcePinId}`;
    sourceCurrentByPin.set(outputRef, (sourceCurrentByPin.get(outputRef) ?? 0) + drawMa);
    const outputModel = getPartSimulation(activeLink.sourceBoard);
    if (outputModel && !outputModel.readout) {
      const current = (boardStates[activeLink.sourceBoard.id]?.currentMa ?? 0) + drawMa;
      boardStates[activeLink.sourceBoard.id] = { boardId: activeLink.sourceBoard.id, active: true, status: "powered",
        voltageV: outV, currentMa: current, detail: `${outV.toFixed(1)}V · ${current.toFixed(1)} mA` };
    }
    const outputStamp = modelSources.find(source => source.boardId === activeLink.sourceBoard.id && refByNodeIndex[source.posIdx] === outputRef);
    if (outputStamp && sourceCurrentByPin.get(outputRef)! > (outputStamp.shortCircuitMa ?? 2000) && !countedBoards.has(outputStamp.boardId)) {
      countedBoards.add(outputStamp.boardId);
      shortCircuit = true;
      alerts.push({ severity: "error", boardId: outputStamp.boardId, message: `Short circuit on ${activeLink.sourceBoard.name} (${(sourceCurrentByPin.get(outputRef)! / 1000).toFixed(1)}A draw)!` });
    }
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
          const link = findWiredBarrelPowerSource(diagram, mcu) ?? (input.mcuUsbPower?.[mcu.id] === false ? null : findWiredUsbPowerSource(diagram, mcu));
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
    const model = getPartSimulation(board);
    const readout = model?.readout;
    if (readout) {
      boardStates[board.id] = readout({ board, input, alerts, state: modelState(board.id),
        voltage: id => pinVoltages[board.id + "." + id] ?? null,
        sourceCurrentMa: id => sourceCurrentByPin.get(board.id + "." + id) ?? 0,
        driven: id => drivenNodes.has(nodeIndexByRef.get(board.id + "." + id) ?? -1),
        findPin: (pattern, fallback) => findPinByPattern(board, pattern, fallback),
        numberProp: (key, fallback) => readNumericProp(board, key, fallback),
        stringProp: (key, fallback) => readStringProp(board, key, fallback),
      });
      continue;
    }
    if (model) continue;
    if (board.kind === "mcu") {
      const mcuOn = Boolean(mcuPoweredMap.get(board.id));
      const usbOn = isMcuUsbPowered(diagram, board, input);
      const logicV = getBoardLogicVoltage(board);
      boardStates[board.id] = {
        boardId: board.id,
        status: mcuOn ? "powered" : "idle",
        active: mcuOn,
        voltageV: mcuOn ? logicV : 0,
        detail: mcuOn ? (usbOn && !findWiredBarrelPowerSource(diagram, board) ? `${logicV.toFixed(1)}V USB` : `${logicV.toFixed(1)}V EXT`) : "UNPOWERED",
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
    const connected = buildContinuityGraph(diagram, input).walk([redPinRef]).refs.has(blackPinRef);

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
