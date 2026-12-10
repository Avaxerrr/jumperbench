import {createSignalDomainContext,findSignalDomainIssues} from "./parts/signalDomainChecks.js";
import {resolveSignalDomains,type SignalDomainState} from "./signalDomains.js";
import { buildContinuityGraph } from "./parts/connectivity.js";
import { findPartPowerCable, getControllerRailConnections, getPartCableReturn, partHasUsbPower, resolvePartPowerSource } from "./parts/power.js";
import { getPartBonds, getPartDefinition, getPartSimulation, hasPartControl, isPartController, isPartGpioPin } from "./parts/registry.js";
import { getPsuChannel, getPsuOutputVoltage, isBenchPsu, PSU_CHANNELS } from "./powerSupply.js";
import { resolveComponentProps } from "./componentSpecs.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";
import { buildPowerAvailability, usesProfileUsbSource, conflictingProfilePowerInputs } from "./powerAccounting.js";
import { getPowerProfileConverters } from "./powerProfiles.js";
import { wireResistanceOhms } from "./powerPhysics.js";
import { getUnmodeledPoweredLoads } from "./powerCoverage.js";
import {initialCircuitRuntime,externallyConnectedTerminal} from './runtimeModels.js';
import {resolveManagedDiagram} from './powerRuntime.js';
import type {
  NormalizedBoard,
  NormalizedDiagram,
  NormalizedPin,
  NormalizedWire,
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
  /** Explicit DC profile scenario; does not execute firmware or simulate a transient peak. */
  powerProfileScenario?: "typical" | "peak";
  timeMs?: number;
  batterySoc?: Record<string, number>;
  temperaturesC?: Record<string, number>;
  /** Serializable per-device state advanced once per scenario interval. */
  runtimeStates?: Record<string, unknown>;
  runtimeCommands?: Record<string, unknown>;
  simulationTimeSeconds?: number;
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
  /** Boundary input power for an explicitly modeled part. */
  powerMw?: number;
  powerLossMw?: number;
  temperatureC?: number;
  rippleMv?: number;
  powerStages?: Record<string, {inputMa:number;outputMa:number;inputVoltageV:number;outputVoltageV:number;powerLossMw:number;temperatureC?:number;rippleMv?:number}>;
  /** Voltage across primary terminals in Volts. */
  voltageV?: number;
  /** Short human-readable readout (e.g. "14.2 mA", "CLOSED", "SCREEN ON", "COIL ON · NO"). */
  detail?: string;
}

export interface SimulationAlert {
  severity: "error" | "warning";
  boardId?: string;
  message: string;
  /** Stable diagnostic category for profile applicability; separate from hardware measurement. */
  code?: "profile-signal-domain" | "profile-range" | "profile-overload" | "profile-backfeed" | "profile-nonconvergent" | "profile-unknown" | "profile-thermal" | "power-legacy-boundary" | "power-legacy-estimate";
}

export interface PsuChannelState { voltageV: number; currentMa: number; enabled: boolean; currentLimited: boolean; }

export interface SimulationResult {
  signalDomains?:Record<string,SignalDomainState[]>;
  runtimeStates?: Record<string, unknown>;
  psuChannels?: Record<string, PsuChannelState>;
  powered: boolean;
  pinVoltages: Record<string, number | null>;
  /** Island component ID per pinRef so a 2-probe multimeter knows whether two pins share a circuit. */
  pinIslandIds: Record<string, number>;
  wireStates: Record<string, SimulatedWireState>;
  boardStates: Record<string, SimulatedBoardState>;
  totalCurrentMa: number;
  /** Delivered primary-source terminal power; unlike summed mA this spans voltage domains. */
  totalInputPowerMw?: number;
  sourcePower?: Array<{ boardId: string; pinRef: string; returnRef: string; voltageV: number; currentMa: number; powerMw: number }>;
  converged?: boolean;
  profileValidity?: { valid: boolean; issues: SimulationAlert[] };
  /** Whether source-terminal watts are supported, including legacy supply boundaries. */
  powerValidity?: { valid: boolean; estimated?: boolean; issues: SimulationAlert[] };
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

function sourceResistance(board: NormalizedBoard): number {
  const raw = board.props?.internalResistanceOhms;
  const value = raw === undefined ? readNumericProp(board, "internalResistanceOhms", SOURCE_INTERNAL_OHMS) :
    typeof raw === "number" || typeof raw === "string" && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(value) || value < 0.001 || value > 1000000) throw new Error(`${board.name}: DC source resistance must be within 0.001–1000000Ω.`);
  return value;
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
  currentA?:number;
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
  input={...input,runtimeStates:initialCircuitRuntime(diagram,input)};
  diagram=resolveManagedDiagram(diagram,input);
  if(input.timeMs!==undefined&&(!Number.isFinite(input.timeMs)||input.timeMs<0))throw new Error("Power scenario time must be finite and nonnegative.");
  if(Object.values(input.batterySoc??{}).some(soc=>!Number.isFinite(soc)||soc<0||soc>1))throw new Error("Battery SOC must be between 0 and 1.");
  if(Object.values(input.temperaturesC??{}).some(temperature=>!Number.isFinite(temperature)||temperature< -273.15))throw new Error("Power scenario temperature must be finite and above absolute zero.");
  const pinVoltages: Record<string, number | null> = {};
  const pinIslandIds: Record<string, number> = {};
  const wireStates: Record<string, SimulatedWireState> = {};
  const boardStates: Record<string, SimulatedBoardState> = {};
  const alerts: SimulationAlert[] = [];
  const cableDisconnected=(wire:NormalizedWire)=>{
    const a=diagram.pinMap.get(wire.fromRef)!,b=diagram.pinMap.get(wire.toRef)!;
    return a.role==="usb_power"&&b.role==="usb_power"&&[a,b].some(pin=>hasPartControl(diagram.boardMap.get(pin.boardId)!,"usbPower")&&input.mcuUsbPower?.[pin.boardId]===false);
  };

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
  const wireResistances=new Map(diagram.wires.map(wire=>[wire.id,wireResistanceOhms(wire)]));
  const refByNodeIndex: string[] = [];
  const bundledReturns = new Map<string, string>();
  for (const board of diagram.boards) {
    for (const pin of board.pins) {
      nodeIndexByRef.set(pin.ref, refByNodeIndex.length);
      refByNodeIndex.push(pin.ref);
    }
    // A one-port USB/barrel supply includes a return inside the cable. It is a
    // local solver node, never a global ground or a new user-visible terminal.
    if (!getPartSimulation(board) && board.kind === "psu" && !board.pins.some(pin => pin.role === "gnd") &&
      board.pins.some(pin => pin.role === "usb_power" || pin.role === "barrel_power")) {
      const ref = `${board.id}.$RETURN`;
      if (diagram.pinMap.has(ref)) throw new Error(`Reserved bundled return terminal on ${board.id}`);
      bundledReturns.set(board.id, ref);
      nodeIndexByRef.set(ref, refByNodeIndex.length); refByNodeIndex.push(ref);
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
  const cableReturnRef = (board: NormalizedBoard, pinId: string) => getPartCableReturn(board, pinId)?.ref ?? bundledReturns.get(board.id);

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
    if(cableDisconnected(wire))continue;
    const b = nodeIndexByRef.get(wire.toRef);
    if (a !== undefined && b !== undefined) addStructEdge(a, b);
    const fp = diagram.pinMap.get(wire.fromRef)!;
    const tp = diagram.pinMap.get(wire.toRef)!;
    if (fp.role === tp.role && (fp.role === "usb_power" || fp.role === "barrel_power")) {
      const fg = cableReturnRef(diagram.boardMap.get(fp.boardId)!, fp.id);
      const tg = cableReturnRef(diagram.boardMap.get(tp.boardId)!, tp.id);
      if (fg && tg) addStructEdge(nodeIndexByRef.get(fg)!, nodeIndexByRef.get(tg)!);
    }
  }

  const preferredRefPriority = new Int32Array(N); // Higher = better 0V reference anchor
  for (const board of diagram.boards) {
    const model = getPartSimulation(board);
    const bundledReturn = bundledReturns.get(board.id);
    if (bundledReturn) {
      const index = nodeIndexByRef.get(bundledReturn)!; preferredRefPriority[index] = 100;
      for (const pin of board.pins) addStructEdge(index, nodeIndexByRef.get(pin.ref)!);
    }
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
    const gndPin = findGndPin(board);
    const returnRef = gndPin?.ref ?? bundledReturns.get(board.id);
    if (!returnRef) continue;
    const negIdx = nodeIndexByRef.get(returnRef)!;

    if (board.kind === "psu") {
      const outV = getPsuOutputVoltage(board);
      for (const pin of board.pins) {
        if (pin.ref === returnRef || pin.role === "gnd") continue;
        if (
          pin.role === "power_5v" ||
          pin.role === "power_3v3" ||
          pin.role === "power_vin" ||
          pin.role === "power_vcc" ||
          pin.role === "usb_power" || pin.role === "barrel_power" ||
          /\+|vout|vcc|3v3|5v/i.test(pin.label)
        ) {
          const channel = getPsuChannel(board, pin.id);
          if (channel && !channel.enabled) continue;
          const pinV = getPsuOutputVoltage(board,pin);
          const posIdx = nodeIndexByRef.get(pin.ref)!;
          primarySources.push({
            posIdx,
            negIdx,
            voltageV: pinV,
            resistanceOhms: sourceResistance(board),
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
        if (pin.ref === returnRef || pin.role === "gnd") continue;
        const posIdx = nodeIndexByRef.get(pin.ref)!;
        primarySources.push({
          posIdx,
          negIdx,
          voltageV: nomV,
          resistanceOhms: sourceResistance(board),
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
  const MAX_ITERS = 64;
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
  const legacyInputCurrents=new Map<string,number>();
  const legacyBoundaries=new Map<string,{pinId:string;known:boolean;implicit:boolean}>();
  const modelStates = new Map<string, Record<string, string | number | boolean>>();
  const modelState = (id: string) => { const state = modelStates.get(id) ?? {}; modelStates.set(id, state); return state; };
  const mcuUsbSources: FloatingSourceBranch[] = [];
  const modelSources: FloatingSourceBranch[] = [];
  // Custom component models also use the public closed-supply capability.
  let supplyAvailability = buildPowerAvailability(diagram, input);
  const hasLivePowerPaths=diagram.boards.some(board=>{const power=getPartDefinition(board)?.power;return power?.dependentSources||power?.liveConnections;});
  const profileUsbSources=new Map(diagram.boards.map(board=>[board.id,usesProfileUsbSource(diagram,board,input)]));
  const profileInputConflicts=new Map(diagram.boards.map(board=>[board.id,conflictingProfilePowerInputs(diagram,board,input,supplyAvailability?.sources)]));
  // Keep each regulated output/return pair on the solved Thevenin constraint.
  // Independently damping these stiff nodes invents a huge startup branch current
  // (Vset - partially blended Vout)/R and can falsely collapse a valid converter.
  const regulatedNodes = new Set<number>();
  for (const board of diagram.boards) for(const stage of getPowerProfileConverters(board)) {
    regulatedNodes.add(nodeIndexByRef.get(`${board.id}.${stage.output.pinId}`)!);
    regulatedNodes.add(nodeIndexByRef.get(`${board.id}.${stage.output.returnPinId}`)!);
  }
  for(const board of diagram.boards)if(board.powerProfile?.kind==='system'&&board.powerProfile.charger){regulatedNodes.add(nodeIndexByRef.get(`${board.id}.${board.powerProfile.charger.batteryPinId}`)!);regulatedNodes.add(nodeIndexByRef.get(`${board.id}.${board.powerProfile.charger.returnPinId}`)!);}
  for(const board of diagram.boards)if(board.powerProfile?.kind==='system'&&board.powerProfile.protection){const p=board.powerProfile.protection;for(const id of[p.chargeGatePinId,p.dischargeGatePinId,p.returnPinId])regulatedNodes.add(nodeIndexByRef.get(`${board.id}.${id}`)!);}
  let lastDelta = 0;

  for (let iter = 0; iter < MAX_ITERS; iter++) {
    const isFinalPass = iter === MAX_ITERS - 1;
    if(hasLivePowerPaths)supplyAvailability=buildPowerAvailability(diagram,input,ref=>{const index=nodeIndexByRef.get(ref);return index===undefined?null:V[index]!;},(board,id,options)=>externallyConnectedTerminal(diagram,input,board,id,options));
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
      if(cableDisconnected(wire))continue;
      const fp = diagram.pinMap.get(wire.fromRef);
      const tp = diagram.pinMap.get(wire.toRef);
      if (
        (fp?.role === "usb_power" && tp?.role === "usb_power") ||
        (fp?.role === "barrel_power" && tp?.role === "barrel_power")
      ) {
        const fg = cableReturnRef(diagram.boardMap.get(wire.fromBoardId)!, fp.id);
        const tg = cableReturnRef(diagram.boardMap.get(wire.toBoardId)!, tp.id);
        if (fg && tg) {
          const a = nodeIndexByRef.get(fg)!;
          const b = nodeIndexByRef.get(tg)!;
          stampResistor(a, b, wireResistances.get(wire.id)!);
          if (isFinalPass) addAdj(a, b);
        }
        // Both conductors are physical for every receiver, including legacy MCUs.
      }
      const a = nodeIndexByRef.get(wire.fromRef);
      const b = nodeIndexByRef.get(wire.toRef);
      if (a === undefined || b === undefined) continue;
      stampResistor(a, b, wireResistances.get(wire.id)!);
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
          runtimeState:input.runtimeStates?.[board.id],terminalConnected:(id,options)=>externallyConnectedTerminal(diagram,input,board,id,options),
          implicitUsbSource: profileUsbSources.get(board.id),
          voltage: id => V[index(id)]!,
          findPin: (pattern, fallback) => findPinByPattern(board, pattern, fallback),
          numberProp: (key, fallback) => readNumericProp(board, key, fallback),
          stringProp: (key, fallback) => readStringProp(board, key, fallback),
          resistor: (a, b, ohms, conducting = ohms < OPEN_RESISTANCE_OHMS) => { stampResistor(index(a), index(b), ohms); if (isFinalPass && conducting) addAdj(index(a), index(b)); },
          current: (a, b, amps) => {
            if (!Number.isFinite(amps) || amps < 0) throw new Error(`Invalid current sink in ${board.kind}`);
            const ai = index(a), bi = index(b); I[ai] = I[ai]! - amps; I[bi] = I[bi]! + amps;
            if (isFinalPass && amps > 0) addAdj(ai, bi);
          },
          supplyConnected: (positive, negative) => supplyAvailability?.hasClosedSupplyPath(`${board.id}.${positive}`, `${board.id}.${negative}`) ?? false,
          diode: (a, b, vf, ohms) => { stampDiodeOn(index(a), index(b), vf, ohms); if (isFinalPass) addAdj(index(a), index(b)); },
          source: (a, b, volts, ohms = SOURCE_INTERNAL_OHMS, options = {}) => {
            const config = typeof options === "boolean" ? { driving: options } : options;
            const driving = config.driving !== false;
            if (!Number.isFinite(volts) || !Number.isFinite(ohms) || ohms <= 0 ||
              (config.shortCircuitMa !== undefined && (!Number.isFinite(config.shortCircuitMa) || config.shortCircuitMa <= 0))) {
              throw new Error(`Invalid voltage source in ${board.kind}`);
            }
            const posIdx = index(a), negIdx = index(b);
            let limitedCurrent:number|undefined;
            if(config.currentLimitMa!==undefined){
              if(!Number.isFinite(config.currentLimitMa)||config.currentLimitMa<=0)throw new Error('Source current limit must be finite and positive.');
              const key=`limited-source:${a}:${b}`,prior=modelState(board.id)[key]===true;
              const terminal=V[posIdx]!-V[negIdx]!,demand=(volts-terminal)/ohms,limit=config.currentLimitMa/1000;
              const limited=iter>0&&(prior?terminal<volts-1e-7:demand>limit+1e-7);
              modelState(board.id)[key]=limited;
              if(limited){limitedCurrent=limit;I[posIdx]=I[posIdx]!+limit;I[negIdx]=I[negIdx]!-limit;}
              else stampFloatingSource(posIdx, negIdx, volts, ohms);
            }else stampFloatingSource(posIdx, negIdx, volts, ohms);
            if (isFinalPass && driving) {
              addAdj(posIdx, negIdx); activeSourceNodes.add(posIdx); activeSourceNodes.add(negIdx);
              if (config.primary !== false) modelSources.push({ posIdx, negIdx, voltageV: volts, resistanceOhms: ohms,...(limitedCurrent===undefined?{}:{currentA:limitedCurrent}),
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

      // Shared legacy boards retain their controls, but all outputs draw energy
      // from one actual supplied boundary. Missing own current remains unknown.
      if (board.kind === "mcu") {
        const ground=findGndPin(board);if(!ground)continue;
        const groundIndex=nodeIndexByRef.get(ground.ref)!,usbOn=isMcuUsbPowered(diagram,board,input),logicV=getBoardLogicVoltage(board);
        const barrel=findWiredBarrelPowerSource(diagram,board),usb=input.mcuUsbPower?.[board.id]===false?null:findWiredUsbPowerSource(diagram,board);
        const cable=barrel??usb;
        let boundary:NormalizedPin|undefined;
        let implicit=false, nominalInput=logicV;
        if(cable){const wire=diagram.wires.find(w=>w.id===cable.wireId)!;boundary=diagram.pinMap.get(wire.fromBoardId===board.id?wire.fromRef:wire.toRef);nominalInput=resolvePartPowerSource(cable.sourceBoard,cable.sourcePinId)?.voltageV??5;}
        else if(usbOn){boundary=board.pins.find(p=>p.role==="power_5v")??board.pins.find(p=>p.role==="power_3v3"||p.role==="power_vcc");implicit=true;nominalInput=boundary?.role==="power_5v"?5:logicV;}
        else{
          const allowed=getPartDefinition(board)?.power?.inputPins;
          boundary=[...board.pins.filter(p=>p.role==="power_5v"||p.role==="power_vin"),...board.pins.filter(p=>p.role==="power_3v3"||p.role==="power_vcc")].filter(p=>!allowed||allowed.includes(p.id)).find(p=>V[nodeIndexByRef.get(p.ref)!]!-V[groundIndex]!>=(p.role==="power_3v3"||p.role==="power_vcc"?logicV*.9:4));
        }
        if(!boundary){mcuPoweredMap.set(board.id,false);legacyInputCurrents.set(board.id,0);continue;}
        const boundaryIndex=nodeIndexByRef.get(boundary.ref)!;
        if(implicit){stampFloatingSource(boundaryIndex,groundIndex,nominalInput,SOURCE_INTERNAL_OHMS);if(isFinalPass){addAdj(boundaryIndex,groundIndex);activeSourceNodes.add(boundaryIndex);activeSourceNodes.add(groundIndex);mcuUsbSources.push({posIdx:boundaryIndex,negIdx:groundIndex,voltageV:nominalInput,resistanceOhms:SOURCE_INTERNAL_OHMS,boardId:board.id,isPrimarySource:true});}}
        const vin=V[boundaryIndex]!-V[groundIndex]!,directLogic=boundary.role==="power_3v3"||boundary.role==="power_vcc";
        const active=vin>=(directLogic?logicV*.9:Math.min(4,nominalInput*.8));
        const wasActive=mcuPoweredMap.get(board.id)===true;mcuPoweredMap.set(board.id,active);
        if(!active){legacyInputCurrents.set(board.id,0);continue;}
        const declared=getPartDefinition(board)?.power?.draw?.(board)??getBoardDatabaseEntry(board.template)?.electrical;
        const ownMa=typeof declared?.typicalMa==="number"&&Number.isFinite(declared.typicalMa)&&declared.typicalMa>=0?declared.typicalMa:undefined;
        let demandMa=ownMa??0;
        const chargeOutput=(pinIndex:number,setVoltage:number,resistance:number)=>{
          stampFloatingSource(pinIndex,groundIndex,setVoltage,resistance);
          const outputAmps=wasActive?Math.max(0,(setVoltage-(V[pinIndex]!-V[groundIndex]!))/resistance):0;
          demandMa+=setVoltage*outputAmps/vin*1000;
          if(isFinalPass){addAdj(pinIndex,groundIndex);activeSourceNodes.add(pinIndex);activeSourceNodes.add(groundIndex);}
        };
        const five=board.pins.find(p=>p.role==="power_5v");
        if(usb&&five){const fi=nodeIndexByRef.get(five.ref)!;stampResistor(boundaryIndex,fi,WIRE_RESISTANCE_OHMS);if(isFinalPass)addAdj(boundaryIndex,fi);}
        // Duplicate named contacts already share declared controller buses.
        const logic=board.pins.find(p=>p.role==="power_3v3");
        if(logic&&!directLogic)chargeOutput(nodeIndexByRef.get(logic.ref)!,3.3,SOURCE_INTERNAL_OHMS);
        if(five&&!usb&&boundary.role!=="power_5v"&&!directLogic&&five.ref!==boundary.ref)chargeOutput(nodeIndexByRef.get(five.ref)!,5,SOURCE_INTERNAL_OHMS);
        for(const pin of board.pins){if(!isPartGpioPin(board,pin))continue;const mode=input.gpioDrive[pin.ref],index=nodeIndexByRef.get(pin.ref)!;
          if(mode==="high")chargeOutput(index,directLogic?vin:logicV,GPIO_OUTPUT_OHMS);
          else if(mode==="low"){stampResistor(index,groundIndex,GPIO_OUTPUT_OHMS);if(isFinalPass)addAdj(index,groundIndex);}}
        I[boundaryIndex]=I[boundaryIndex]!-demandMa/1000;I[groundIndex]=I[groundIndex]!+demandMa/1000;
        legacyInputCurrents.set(board.id,demandMa);
        if(isFinalPass){addAdj(boundaryIndex,groundIndex);legacyBoundaries.set(board.id,{pinId:boundary.id,known:ownMa!==undefined,implicit});}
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
        iter === 0 || iter >= MAX_ITERS - 2 || regulatedNodes.has(i)
          ? nextV[i]!
          : 0.65 * nextV[i]! + 0.35 * V[i]!;
      const delta = Math.abs(blended - V[i]!);
      if (delta > maxDelta) maxDelta = delta;
      V[i] = blended;
    }

    if (maxDelta < 1e-6 && iter >= 4 && iter < MAX_ITERS - 1) {
      iter = MAX_ITERS - 2;
    }
    lastDelta = maxDelta;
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
    if(cableDisconnected(wire))continue;
    const a = nodeIndexByRef.get(wire.fromRef);
    const b = nodeIndexByRef.get(wire.toRef);
    if (a === undefined || b === undefined) continue;
    const driven = drivenNodes.has(a) && drivenNodes.has(b);
    const va = V[a]!;
    const vb = V[b]!;
    const currentAmps = driven ? (va - vb) / wireResistances.get(wire.id)! : 0;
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
  let totalInputPowerMw = 0;
  const sourcePower: NonNullable<SimulationResult["sourcePower"]> = [];
  let shortCircuit = false;
  const allPrimary = [...primarySources, ...mcuUsbSources, ...modelSources];
  const copper = Array.from({ length: N }, () => new Map<number,number>());
  const joinCopper = (a: string, b: string, resistance= WIRE_RESISTANCE_OHMS) => {
    const ai = nodeIndexByRef.get(a), bi = nodeIndexByRef.get(b);
    if (ai !== undefined && bi !== undefined) { const prior=copper[ai]!.get(bi), effective=prior===undefined?resistance:1/(1/prior+1/resistance);copper[ai]!.set(bi,effective);copper[bi]!.set(ai,effective); }
  };
  for (const wire of diagram.wires) {
    if(cableDisconnected(wire))continue;
    joinCopper(wire.fromRef, wire.toRef,wireResistances.get(wire.id)!);
    const a = diagram.pinMap.get(wire.fromRef)!, b = diagram.pinMap.get(wire.toRef)!;
    if (a.role === b.role && (a.role === "usb_power" || a.role === "barrel_power")) {
      const ar = cableReturnRef(diagram.boardMap.get(a.boardId)!, a.id), br = cableReturnRef(diagram.boardMap.get(b.boardId)!, b.id);
      if (ar && br) joinCopper(ar, br,wireResistances.get(wire.id)!);
    }
  }
  for (const board of diagram.boards) {
    for (const [a, b] of [...getPartBonds(board), ...getControllerRailConnections(board), ...(getPartDefinition(board)?.power?.shortConnections?.(board, input) ?? [])]) {
      const connection=board.powerProfile?.kind==="system"?board.powerProfile.connections.find(c=>c.fromPinId===a&&c.toPinId===b||c.fromPinId===b&&c.toPinId===a):undefined;
      joinCopper(`${board.id}.${a}`, `${board.id}.${b}`,connection?.resistanceOhms??WIRE_RESISTANCE_OHMS);
    }
    if (!getPartSimulation(board)) {
      const grounds = board.pins.filter(pin => pin.role === "gnd");
      for (const pin of grounds.slice(1)) joinCopper(grounds[0]!.ref, pin.ref);
    }
  }
  const copperShort = (start: number, end: number,source:FloatingSourceBranch) => {
    const threshold=source.shortCircuitMa??2000,maximumPathResistance=Math.abs(source.voltageV)/(threshold/1000)-source.resistanceOhms;
    if(maximumPathResistance<=0)return false;
    const distances=new Map<number,number>([[start,0]]),queue:Array<{node:number;distance:number}>=[{node:start,distance:0}];
    while(queue.length){queue.sort((a,b)=>a.distance-b.distance);const step=queue.shift()!;if(step.distance!==distances.get(step.node)||step.distance>=maximumPathResistance)continue;
      if(step.node===end)return true;
      for(const[next,resistance]of copper[step.node]!){const candidate=step.distance+resistance;if(candidate<(distances.get(next)??Infinity)){distances.set(next,candidate);queue.push({node:next,distance:candidate});}}
    }return false;
  };
  const countedBoards = new Set<string>();
  const mcuDrawById = new Map<string, number>();
  const sourceCurrentByPin = new Map<string, number>();
  const sourceSignedCurrentByPin = new Map<string, number>();
  for (const s of allPrimary) {
    if (s.voltageV === 0) continue;
    const vTerm = V[s.posIdx]! - V[s.negIdx]!;
    const iAmps = s.currentA??(s.voltageV - vTerm) / s.resistanceOhms;
    const iMa = s.voltageV * iAmps > 0 ? Math.abs(iAmps) * 1000 : 0;
    const powerMw = vTerm * iAmps * 1000;
    totalInputPowerMw += Math.max(0, powerMw);
    sourcePower.push({ boardId: s.boardId, pinRef: refByNodeIndex[s.posIdx]!, returnRef: refByNodeIndex[s.negIdx]!,
      voltageV: vTerm, currentMa: iAmps * 1000, powerMw });
    // Avoid double-counting series batteries' shared current (only add positive supply draw)
    totalCurrentMa += iMa;
    const sourceRef = refByNodeIndex[s.posIdx]!;
    sourceCurrentByPin.set(sourceRef, (sourceCurrentByPin.get(sourceRef) ?? 0) + iMa);
    sourceSignedCurrentByPin.set(sourceRef,(sourceSignedCurrentByPin.get(sourceRef)??0)+iAmps*1000);
    mcuDrawById.set(s.boardId, (mcuDrawById.get(s.boardId) ?? 0) + iMa);
    if (getPartSimulation(diagram.boardMap.get(s.boardId)!) && !getPartSimulation(diagram.boardMap.get(s.boardId)!)?.readout) {
      const current = (boardStates[s.boardId]?.currentMa ?? 0) + iMa;
      boardStates[s.boardId] = { boardId: s.boardId, status: "powered", active: true,
        voltageV: s.voltageV, currentMa: current, detail: `${s.voltageV.toFixed(1)}V · ${current.toFixed(1)} mA` };
    }
    const profileCircuit = diagram.boards.some(board => board.powerProfile && board.powerProfile.kind !== "reference");
    const collapsedSource = Math.abs(vTerm) < Math.max(0.1, Math.abs(s.voltageV) * 0.2);
    const isShort = iMa > (s.shortCircuitMa ?? 2000) && (!profileCircuit || s.shortCircuitMa !== undefined || collapsedSource || copperShort(s.posIdx, s.negIdx,s));
    if (isShort && !countedBoards.has(s.boardId)) {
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

  const powerNotes:SimulationAlert[]=[];
  for(const [id,boundary]of legacyBoundaries){
    mcuDrawById.set(id,legacyInputCurrents.get(id)??0);
    const board=diagram.boardMap.get(id)!;
    const note:SimulationAlert={severity:"warning",boardId:id,code:boundary.known?"power-legacy-estimate":"power-legacy-boundary",
      message:boundary.known?`${board.name}: power is conserved through the selected supply, declared own-current rating and an ideal internal conversion approximation. Regulator/mux/driver losses require a characterized system profile.`:`${board.name}: own-board consumption is unspecified. Known external loads are modeled, but total source demand is incomplete.`};
    if(boundary.known)powerNotes.push(note);else alerts.push(note);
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
      for (const source of primarySources) {
        if (source.boardId === board.id && refByNodeIndex[source.posIdx] === ref) {
          currentMa += Math.max(0, (source.voltageV - (V[source.posIdx]! - V[source.negIdx]!)) / source.resistanceOhms * 1000);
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
        runtimeState:input.runtimeStates?.[board.id],terminalConnected:(id,options)=>externallyConnectedTerminal(diagram,input,board,id,options),
        voltage: id => {
          const index = nodeIndexByRef.get(board.id + "." + id);
          return board.powerProfile ? index !== undefined && drivenNodes.has(index) ? V[index]! : null : pinVoltages[board.id + "." + id] ?? null;
        },
        sourceCurrentMa: id => sourceCurrentByPin.get(board.id + "." + id) ?? 0,
        sourceSignedCurrentMa: id=>sourceSignedCurrentByPin.get(board.id+"."+id)??0,
        driven: id => drivenNodes.has(nodeIndexByRef.get(board.id + "." + id) ?? -1),
        conflictingPowerInputs:profileInputConflicts.get(board.id),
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

  const domainContext=createSignalDomainContext(diagram,input,undefined,hasLivePowerPaths?ref=>pinVoltages[ref]??null:undefined,(board,id,options)=>externallyConnectedTerminal(diagram,input,board,id,options));
  // Legacy controller readouts historically reported the nominal generated rail.
  // Check the actual externally supplied header as well: a nominal label cannot
  // hide an overvoltage delivered at that contact.
  for(const board of diagram.boards){if(board.powerProfile||!isPartController(board))continue;
    const inputIds=getPartDefinition(board)?.power?.inputPins??board.pins.filter(pin=>['power_3v3','power_5v','power_vin','power_vcc'].includes(pin.role)).map(pin=>pin.id);
    for(const id of inputIds){const pin=board.pins.find(pin=>pin.id===id),ret=getPartCableReturn(board,id),range=pin?.voltage??board.voltage;
      if(!pin||!ret||!range||!domainContext.availability.hasClosedSupplyPath(pin.ref,ret.ref))continue;
      const voltageV=(pinVoltages[pin.ref]??0)-(pinVoltages[ret.ref]??0);
      if(voltageV<=range.max+Math.max(1,Math.abs(voltageV))*1e-7)continue;
      alerts.push({severity:'error',code:'profile-range',boardId:board.id,message:`${board.name} ${pin.label} receives ${voltageV.toFixed(3)}V, above its declared ${range.max}V maximum.`});
      boardStates[board.id]={...boardStates[board.id]!,active:false,status:'overvoltage',voltageV,detail:`OVERVOLTAGE � ${voltageV.toFixed(2)}V at ${pin.label}`};
    }
  }

  const signalDomains:Record<string,SignalDomainState[]>={};
  for(const board of diagram.boards){const domains=domainContext.byBoard.get(board.id);if(!domains)continue;
    const solved=resolveSignalDomains(board,id=>pinVoltages[`${board.id}.${id}`]??null);
    signalDomains[board.id]=domains.map((domain,i)=>domain.status==='known'?{...solved[i]!,sourceRefs:domain.sourceRefs}:domain);
  }
  for(const issue of findSignalDomainIssues(diagram,input,undefined,domainContext))alerts.push({severity:issue.kind==='unknown'?'warning':'error',code:'profile-signal-domain',message:issue.message,boardId:issue.boardIds[0]});
  const converged = Number.isFinite(lastDelta) && lastDelta < 1e-5 && V.every(Number.isFinite);
  if (!converged) {
    alerts.push({ severity: "error", code: "profile-nonconvergent", message: "The DC profile solver did not converge to a stable operating point. Displayed numerical results are provisional; check source impedance, voltage validity and constant-power demand." });
  }
  for(const unknown of getUnmodeledPoweredLoads(diagram,input,supplyAvailability))if(!alerts.some(alert=>alert.code==="profile-unknown"&&alert.boardId===unknown.boardId))alerts.push({severity:"warning",code:"profile-unknown",boardId:unknown.boardId,message:unknown.reason});
  return {
    powered: true,
    pinVoltages,
    pinIslandIds,
    wireStates,
    boardStates,
    psuChannels,
    totalCurrentMa: Number(totalCurrentMa.toFixed(1)),
    totalInputPowerMw, sourcePower, converged,runtimeStates:input.runtimeStates,...(Object.keys(signalDomains).length?{signalDomains}:{}),
    profileValidity: { valid: !alerts.some(alert => alert.code?.startsWith("profile-")), issues: alerts.filter(alert => alert.code?.startsWith("profile-")) },
    powerValidity: { valid: !alerts.some(alert => alert.severity === "error" || alert.code?.startsWith("profile-") || alert.code?.startsWith("power-")), estimated:powerNotes.length>0,
      issues: [...alerts.filter(alert => alert.severity === "error" || alert.code?.startsWith("profile-") || alert.code?.startsWith("power-")),...powerNotes] },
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
