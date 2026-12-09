import type { NormalizedBoard, NormalizedDiagram, NormalizedPin } from "../schema.js";
import { getBoardDatabaseEntry } from "../boardDatabase.js";
import type { SimulationInputState } from "../simulate.js";
import type { PartPowerRail } from "./types.js";
import { getPartBonds, getPartDefinition, getPartPowerSources, getPartSimulation, isPartController } from "./registry.js";
import { resolveComponentProps } from "./properties.js";
import { getPsuChannel } from "../powerSupply.js";

/** Resolve the exact output, including disabled declarations. Metadata replaces legacy source inference. */
export function resolvePartPowerSource(board: NormalizedBoard, pinId: string): PartPowerRail | null {
  if (getPartDefinition(board)?.power?.sources) return getPartPowerSources(board).find(source => source.pinId === pinId) ?? null;
  if (getPartSimulation(board) && board.kind !== "regulator") return null;
  const pin = board.pins.find(pin => pin.id === pinId);
  if (!pin || pin.role === "gnd" || (!pin.role.startsWith("power_") && pin.role !== "usb_power" && pin.role !== "barrel_power")) return null;
  const props = resolveComponentProps(board);
  if (board.kind === "mcu" && (pin.role === "power_5v" || pin.role === "power_3v3")) {
    const five = pin.role === "power_5v";
    return { pinId, voltageV: five ? 5 : 3.3, maxCurrentMa: getBoardDatabaseEntry(board.template)?.electrical?.railOutputMaxMa?.[five ? "5v" : "3v3"] ?? (five ? 500 : 300), railId: five ? "5v" : "3v3" };
  }
  if (board.kind === "psu") {
    const channel = getPsuChannel(board, pinId);
    if (channel) return { pinId, voltageV: channel.voltageV, maxCurrentMa: channel.maxCurrentA * 1000, enabled: channel.enabled, railId: channel.id, label: channel.label };
    return { pinId, voltageV: Number(props.outputVoltageV) || pin.voltage?.min || board.voltage?.min || 5,
      maxCurrentMa: Number(props.maxCurrentA) * 1000 || 2000, railId: "output" };
  }
  if (board.kind === "battery") return { pinId, voltageV: Number(props.nominalVoltageV) || board.voltage?.min || 9, maxCurrentMa: 500, railId: "output" };
  if (board.kind === "regulator" && /out/i.test(pin.id)) return { pinId,
    voltageV: Number(props.outputVoltageV) || pin.voltage?.min || 3.3, maxCurrentMa: Number(props.maxCurrentMa) || 800, railId: "output" };
  return null;
}

export function getPartCableReturn(board: NormalizedBoard, portId: string): NormalizedPin | undefined {
  const policy = getPartDefinition(board)?.power?.returnPin;
  if (policy) {
    const id = policy(board, portId);
    if (id === null) return undefined;
    const pin = board.pins.find(pin => pin.id === id);
    if (!pin) throw new Error(`Cable return for ${board.kind}.${portId} references missing terminal ${id}`);
    return pin;
  }
  return board.pins.find(pin => pin.role === "gnd");
}

/** All source kinds use the same bundled-cable voltage, enable and return policy. */
export function findPartPowerCable(diagram: NormalizedDiagram, receiver: NormalizedBoard, role: "usb_power" | "barrel_power") {
  for (const wire of diagram.wires) {
    const fromReceiver = wire.fromBoardId === receiver.id;
    if (!fromReceiver && wire.toBoardId !== receiver.id) continue;
    const input = diagram.pinMap.get(fromReceiver ? wire.fromRef : wire.toRef);
    const output = diagram.pinMap.get(fromReceiver ? wire.toRef : wire.fromRef);
    const sourceBoard = diagram.boardMap.get(fromReceiver ? wire.toBoardId : wire.fromBoardId);
    if (!input || !output || !sourceBoard || sourceBoard.id === receiver.id || input.role !== role || output.role !== role) continue;
    const source = resolvePartPowerSource(sourceBoard, output.id);
    if (!source || source.enabled === false || source.voltageV <= 0) continue;
    if (input.voltage && (source.voltageV < input.voltage.min || source.voltageV > input.voltage.max)) continue;
    if (role === "usb_power" && (source.voltageV < 4.5 || source.voltageV > 5.5)) continue;
    if (getPartDefinition(sourceBoard)?.power?.returnPin && !getPartCableReturn(sourceBoard, output.id)) continue;
    if (getPartDefinition(receiver)?.power?.returnPin && !getPartCableReturn(receiver, input.id)) continue;
    return { wireId: wire.id, sourceBoard, sourcePinId: output.id, fromSourceToMcu: !fromReceiver };
  }
  return null;
}

/** Repeated controller header positions on one named rail are internally connected. */
export function getControllerRailConnections(board: NormalizedBoard): Array<readonly [string, string]> {
  if (board.kind !== "mcu" || getPartSimulation(board)) return [];
  return ["power_3v3", "power_5v"].flatMap(role => {
    const pins = board.pins.filter(pin => pin.role === role && !pin.unused);
    return pins.slice(1).map(pin => [pins[0]!.id, pin.id] as const);
  });
}

export function getPartPowerConnections(board: NormalizedBoard, input: SimulationInputState) {
  return [...getPartBonds(board), ...(getPartDefinition(board)?.power?.connections?.(board, input) ?? getControllerRailConnections(board))];
}

export function partHasUsbPower(board: NormalizedBoard): boolean {
  if (!isPartController(board)) return false;
  const declared = getPartDefinition(board)?.power?.usb ?? getBoardDatabaseEntry(board.template)?.electrical?.hasUsbPower;
  if (declared !== undefined) return declared;
  return !/\b(pro\s*mini|attiny\d*|atmega\d+p|esp-?01)\b/i.test(`${board.template ?? ""} ${board.name}`);
}

export function getPartPowerLoads(board: NormalizedBoard) {
  return getPartDefinition(board)?.power?.loads?.(board) ?? [];
}

export function isPartPowerOutput(board: NormalizedBoard, pinId: string): boolean {
  const source = resolvePartPowerSource(board, pinId);
  return source !== null && source.voltageV !== 0;
}
