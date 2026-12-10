import type { NormalizedDiagram } from "./schema.js";
import type { SimulationInputState } from "./simulate.js";
import { getPartPowerSupport } from "./powerSupport.js";
import { buildPowerAvailability } from "./powerAccounting.js";
import { getPartCableReturn } from "./parts/power.js";
import { getPartDefinition, getPartSimulation } from "./parts/registry.js";

/** Unknown consumption only invalidates a connected, supplied operating point;
 * an unconnected reference on the canvas does not acquire an invented load. */
export function getUnmodeledPoweredLoads(diagram: NormalizedDiagram, input: SimulationInputState, supplied?:ReturnType<typeof buildPowerAvailability>): Array<{boardId:string;reason:string}> {
  if (!input.powered) return [];
  const availability = supplied??buildPowerAvailability(diagram, input);
  return diagram.boards.flatMap(board => {
    const support = getPartPowerSupport(board), status = support.status;
    const ratingsOnly = status === "estimated" && !board.powerProfile && !getPartSimulation(board) && !getPartDefinition(board)?.sharedSimulation;
    if (status !== "unknown" && status !== "reference" && !ratingsOnly && !support.uncharacterized) return [];
    const grounds = board.pins.filter(pin => pin.role === "gnd");
    const powered = board.pins.some(pin => {
      if (!pin.role.startsWith("power_") && pin.role !== "usb_power" && pin.role !== "barrel_power") return false;
      const ret = getPartCableReturn(board, pin.id);
      return (ret?[ret]:grounds).some(ground=>availability.hasClosedSupplyPath(pin.ref,ground.ref));
    });
    return powered ? [{boardId:board.id,reason:`${board.name}: supplied component has incomplete electrical demand data.`}] : [];
  });
}
