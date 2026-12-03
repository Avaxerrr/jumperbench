import {
  inferLedForwardVoltage,
  parseOhmsString,
  resolveComponentProps,
} from "./componentSpecs.js";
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
}

export const DEFAULT_SIMULATION_INPUT: SimulationInputState = {
  powered: true,
  switchClosed: {},
  potPosition: {},
  gpioDrive: {},
};

export interface SimulatedWireState {
  wireId: string;
  /** Magnitude of DC current flowing through this wire in milliamps (mA). */
  currentMa: number;
  /** 1 = flowing from -> to, -1 = flowing to -> from, 0 = negligible (< 0.05 mA). */
  direction: 1 | -1 | 0;
  /** Average voltage of the wire in Volts, or null if floating. */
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
  /** Short human-readable readout (e.g. "14.2 mA", "CLOSED", "BURNT! 92 mA"). */
  detail?: string;
}

export interface SimulationAlert {
  severity: "error" | "warning";
  boardId?: string;
  message: string;
}

export interface SimulationResult {
  powered: boolean;
  pinVoltages: Record<string, number | null>;
  wireStates: Record<string, SimulatedWireState>;
  boardStates: Record<string, SimulatedBoardState>;
  totalCurrentMa: number;
  shortCircuit: boolean;
  alerts: SimulationAlert[];
}

const WIRE_RESISTANCE_OHMS = 0.1;
const SOURCE_INTERNAL_OHMS = 0.5;
const GROUND_TIE_OHMS = 0.1;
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

/**
 * Solves a dense linear system A * x = b using Gaussian elimination with partial pivoting.
 * Fast and rock-solid for hobbyist diagrams (typically 10–120 nodes).
 */
function solveLinearSystem(A: Float64Array, b: Float64Array, n: number): Float64Array {
  // Work on copies so caller arrays aren't mutated unexpectedly
  const M = new Float64Array(A);
  const rhs = new Float64Array(b);

  for (let col = 0; col < n; col++) {
    // Partial pivoting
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

interface SourceBranch {
  nodeIdx: number;
  voltageV: number;
  resistanceOhms: number;
  boardId: string;
}

/**
 * Runs a DC steady-state nodal simulation on the normalized wiring diagram.
 */
export function simulateDiagram(
  diagram: NormalizedDiagram,
  input: SimulationInputState = DEFAULT_SIMULATION_INPUT,
): SimulationResult {
  const pinVoltages: Record<string, number | null> = {};
  const wireStates: Record<string, SimulatedWireState> = {};
  const boardStates: Record<string, SimulatedBoardState> = {};
  const alerts: SimulationAlert[] = [];

  // Initialize unpowered / baseline state
  for (const board of diagram.boards) {
    for (const pin of board.pins) {
      pinVoltages[pin.ref] = null;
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
      wireStates,
      boardStates,
      totalCurrentMa: 0,
      shortCircuit: false,
      alerts,
    };
  }

  // Index every pin as a node 0..N-1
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
      wireStates,
      boardStates,
      totalCurrentMa: 0,
      shortCircuit: false,
      alerts,
    };
  }

  // Collect active voltage sources and ground references
  const sources: SourceBranch[] = [];
  const groundNodes = new Set<number>();
  const activeSourceNodes = new Set<number>();

  for (const board of diagram.boards) {
    const isPowerBoard =
      board.kind === "psu" ||
      board.kind === "battery" ||
      board.kind === "mcu";

    if (board.kind === "psu") {
      const outV = readNumericProp(
        board,
        "outputVoltageV",
        board.voltage?.min ?? 5,
      );
      for (const pin of board.pins) {
        const idx = nodeIndexByRef.get(pin.ref)!;
        if (pin.role === "gnd" || /gnd|neg|-/i.test(pin.label)) {
          groundNodes.add(idx);
        } else if (
          pin.role === "power_5v" ||
          pin.role === "power_3v3" ||
          pin.role === "power_vin" ||
          pin.role === "power_vcc" ||
          /\+|vout|vcc|3v3|5v/i.test(pin.label)
        ) {
          const pinV =
            pin.voltage?.min ??
            (pin.role === "power_3v3" ? 3.3 : outV);
          sources.push({
            nodeIdx: idx,
            voltageV: pinV,
            resistanceOhms: SOURCE_INTERNAL_OHMS,
            boardId: board.id,
          });
          activeSourceNodes.add(idx);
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
      const nomV = readNumericProp(
        board,
        "nominalVoltageV",
        board.voltage?.min ?? 9,
      );
      for (const pin of board.pins) {
        const idx = nodeIndexByRef.get(pin.ref)!;
        if (pin.role === "gnd" || /gnd|neg|^-$/i.test(pin.label)) {
          groundNodes.add(idx);
        } else {
          sources.push({
            nodeIdx: idx,
            voltageV: nomV,
            resistanceOhms: SOURCE_INTERNAL_OHMS,
            boardId: board.id,
          });
          activeSourceNodes.add(idx);
        }
      }
      boardStates[board.id] = {
        boardId: board.id,
        status: "powered",
        active: true,
        voltageV: nomV,
        detail: `${nomV.toFixed(1)}V`,
      };
    } else if (board.kind === "mcu") {
      const logicV = getBoardLogicVoltage(board);
      for (const pin of board.pins) {
        const idx = nodeIndexByRef.get(pin.ref)!;
        if (pin.role === "gnd") {
          groundNodes.add(idx);
        } else if (pin.role === "power_3v3") {
          sources.push({
            nodeIdx: idx,
            voltageV: 3.3,
            resistanceOhms: SOURCE_INTERNAL_OHMS,
            boardId: board.id,
          });
          activeSourceNodes.add(idx);
        } else if (pin.role === "power_5v") {
          sources.push({
            nodeIdx: idx,
            voltageV: 5.0,
            resistanceOhms: SOURCE_INTERNAL_OHMS,
            boardId: board.id,
          });
          activeSourceNodes.add(idx);
        } else {
          const drive = input.gpioDrive[pin.ref];
          if (drive === "high") {
            sources.push({
              nodeIdx: idx,
              voltageV: logicV,
              resistanceOhms: GPIO_OUTPUT_OHMS,
              boardId: board.id,
            });
            activeSourceNodes.add(idx);
          } else if (drive === "low") {
            sources.push({
              nodeIdx: idx,
              voltageV: 0,
              resistanceOhms: GPIO_OUTPUT_OHMS,
              boardId: board.id,
            });
            activeSourceNodes.add(idx);
          }
        }
      }
      boardStates[board.id] = {
        boardId: board.id,
        status: "powered",
        active: true,
        voltageV: logicV,
        detail: `${logicV.toFixed(1)}V USB`,
      };
    } else if (!isPowerBoard) {
      // Non-power boards may still have internal GND ties between multiple GND pins
      const gndPins = board.pins.filter((p) => p.role === "gnd");
      if (gndPins.length > 1) {
        // Handled as internal short wires in stamping below
      }
    }
  }

  // Iterative piecewise-linear DC solver (handles diodes, LEDs, MOSFETs, transistors)
  let V = new Float64Array(N);
  // Seed initial guess with source voltages to speed nonlinear convergence
  for (const s of sources) {
    V[s.nodeIdx] = s.voltageV;
  }

  const MAX_ITERS = 14;
  const G = new Float64Array(N * N);
  const I = new Float64Array(N);

  const stampResistor = (a: number, b: number, rOhms: number) => {
    const g = 1 / Math.max(1e-4, rOhms);
    G[a * N + a] = G[a * N + a]! + g;
    G[b * N + b] = G[b * N + b]! + g;
    G[a * N + b] = G[a * N + b]! - g;
    G[b * N + a] = G[b * N + a]! - g;
  };

  const stampGround = (a: number, rOhms: number) => {
    const g = 1 / Math.max(1e-4, rOhms);
    G[a * N + a] = G[a * N + a]! + g;
  };

  const stampNortonToGround = (a: number, vSrc: number, rOhms: number) => {
    const g = 1 / Math.max(1e-4, rOhms);
    G[a * N + a] = G[a * N + a]! + g;
    I[a] = I[a]! + vSrc * g;
  };

  /** Stamps a floating voltage drop Vf in series with Ron from anode a -> cathode b (Va - Vb = Vf + I*Ron). */
  const stampDiodeOn = (a: number, b: number, vf: number, rOn: number) => {
    const g = 1 / Math.max(0.5, rOn);
    G[a * N + a] = G[a * N + a]! + g;
    G[b * N + b] = G[b * N + b]! + g;
    G[a * N + b] = G[a * N + b]! - g;
    G[b * N + a] = G[b * N + a]! - g;
    // Current from a to b is g * (Va - Vb - Vf), so inject +g*Vf into a and -g*Vf into b
    I[a] = I[a]! + g * vf;
    I[b] = I[b]! - g * vf;
  };

  // Track which edges are conducting for reachability (floating node detection)
  const adjacency: number[][] = Array.from({ length: N }, () => []);
  const addAdj = (a: number, b: number) => {
    adjacency[a]!.push(b);
    adjacency[b]!.push(a);
  };

  for (let iter = 0; iter < MAX_ITERS; iter++) {
    G.fill(0);
    I.fill(0);
    if (iter === MAX_ITERS - 1) {
      for (let i = 0; i < N; i++) adjacency[i]!.length = 0;
    }

    // Tiny bleed conductance to guarantee invertibility on floating subcircuits
    for (let i = 0; i < N; i++) {
      G[i * N + i] = GMIN_SIEMENS;
    }

    // 1. Ground references
    for (const gIdx of groundNodes) {
      stampGround(gIdx, GROUND_TIE_OHMS);
    }

    // 2. Voltage sources (Norton equivalents)
    for (const s of sources) {
      stampNortonToGround(s.nodeIdx, s.voltageV, s.resistanceOhms);
    }

    // 3. Wires
    for (const wire of diagram.wires) {
      const a = nodeIndexByRef.get(wire.fromRef);
      const b = nodeIndexByRef.get(wire.toRef);
      if (a === undefined || b === undefined) continue;
      stampResistor(a, b, WIRE_RESISTANCE_OHMS);
      if (iter === MAX_ITERS - 1) addAdj(a, b);
    }

    // 4. Component internal branches
    for (const board of diagram.boards) {
      // Tie multiple GND pins on the same breakout/module together
      const gndPins = board.pins.filter((p) => p.role === "gnd");
      for (let k = 1; k < gndPins.length; k++) {
        const a = nodeIndexByRef.get(gndPins[0]!.ref)!;
        const b = nodeIndexByRef.get(gndPins[k]!.ref)!;
        stampResistor(a, b, WIRE_RESISTANCE_OHMS);
        if (iter === MAX_ITERS - 1) addAdj(a, b);
      }

      if (board.kind === "resistor" && board.pins.length >= 2) {
        const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
        const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
        const ohms = readNumericProp(
          board,
          "resistanceOhms",
          parseOhmsString(board.value) ?? 220,
        );
        stampResistor(a, b, Math.max(0.1, ohms));
        if (iter === MAX_ITERS - 1) addAdj(a, b);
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
          if (iter === MAX_ITERS - 1) {
            addAdj(a, w);
            addAdj(w, b);
          }
        }
      } else if (board.kind === "button" || board.kind === "switch") {
        const closed = Boolean(input.switchClosed[board.id]);
        if (board.pins.length === 3) {
          // SPDT: COM + NO + NC
          const com = findPinByPattern(board, /com|^c$|^2$/i, 1)!;
          const noPin = findPinByPattern(board, /^no$|^1$/i, 0)!;
          const ncPin = findPinByPattern(board, /^nc$|^3$/i, 2)!;
          const cIdx = nodeIndexByRef.get(com.ref)!;
          const target = closed ? noPin : ncPin;
          const tIdx = nodeIndexByRef.get(target.ref)!;
          stampResistor(cIdx, tIdx, WIRE_RESISTANCE_OHMS);
          if (iter === MAX_ITERS - 1) addAdj(cIdx, tIdx);
        } else if (board.pins.length >= 2) {
          const a = nodeIndexByRef.get(board.pins[0]!.ref)!;
          const b = nodeIndexByRef.get(board.pins[1]!.ref)!;
          if (closed) {
            stampResistor(a, b, WIRE_RESISTANCE_OHMS);
            if (iter === MAX_ITERS - 1) addAdj(a, b);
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
        if (vDiff >= vf - 0.05) {
          stampDiodeOn(a, b, vf, 15);
          if (iter === MAX_ITERS - 1) addAdj(a, b);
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
        if (vDiff >= vf - 0.05) {
          stampDiodeOn(a, b, vf, 5);
          if (iter === MAX_ITERS - 1) addAdj(a, b);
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
        if (vgs >= vth) {
          stampResistor(dIdx, sIdx, rdsOn);
          if (iter === MAX_ITERS - 1) addAdj(dIdx, sIdx);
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
        if (vbe >= 0.65) {
          stampDiodeOn(bIdx, eIdx, 0.7, 100);
          stampResistor(cIdx, eIdx, 2.0);
          if (iter === MAX_ITERS - 1) {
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
        if (iter === MAX_ITERS - 1) addAdj(a, b);
      }
    }

    const nextV = solveLinearSystem(G, I, N);

    // Damped update for smooth nonlinear convergence
    let maxDelta = 0;
    for (let i = 0; i < N; i++) {
      const blended = iter < MAX_ITERS - 2 ? 0.65 * nextV[i]! + 0.35 * V[i]! : nextV[i]!;
      const delta = Math.abs(blended - V[i]!);
      if (delta > maxDelta) maxDelta = delta;
      V[i] = blended;
    }

    if (maxDelta < 1e-4 && iter >= 2 && iter < MAX_ITERS - 1) {
      // Run one final pass to populate adjacency with converged states
      iter = MAX_ITERS - 2;
    }
  }

  // BFS from active sources + ground nodes to identify truly driven (non-floating) nodes
  const drivenNodes = new Set<number>();
  const queue: number[] = [];
  for (const idx of activeSourceNodes) {
    if (!drivenNodes.has(idx)) {
      drivenNodes.add(idx);
      queue.push(idx);
    }
  }
  for (const idx of groundNodes) {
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

  // Compute total bench supply current & short-circuit detection
  let totalCurrentMa = 0;
  let shortCircuit = false;
  for (const s of sources) {
    if (s.voltageV <= 0) continue;
    const iAmps = (s.voltageV - V[s.nodeIdx]!) / s.resistanceOhms;
    const iMa = Math.max(0, iAmps * 1000);
    totalCurrentMa += iMa;
    if (iMa > 2000) {
      shortCircuit = true;
      const b = diagram.boardMap.get(s.boardId);
      alerts.push({
        severity: "error",
        boardId: s.boardId,
        message: `Short circuit on ${b?.name ?? s.boardId} (${(iMa / 1000).toFixed(1)}A draw)!`,
      });
    }
  }

  // Populate per-board live states
  for (const board of diagram.boards) {
    if (board.kind === "led" && board.pins.length >= 2) {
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
        driven && vDiff >= vf - 0.05 ? Math.max(0, ((vDiff - vf) / 15) * 1000) : 0;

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
        detail: on ? `ON (Vgs ${vgs.toFixed(1)}V)` : `OFF`,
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
    wireStates,
    boardStates,
    totalCurrentMa: Number(totalCurrentMa.toFixed(1)),
    shortCircuit,
    alerts,
  };
}
