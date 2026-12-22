import type { PartSimulationModel } from "../types.js";
import type { NormalizedBoard } from "../../schema.js";
import type { SimulationInputState } from "../../simulate.js";
/** One contact decision for solver islands, the meter and supply graph. */
function contacts(board: NormalizedBoard, input: SimulationInputState): Array<readonly [string, string]> {
    const actuated = Boolean(input.switchClosed[board.id]);
    const closed = board.props?.switchAction === "momentary-nc" ? !actuated : actuated;
    // Four-leg switches expose duplicate copper contacts on each side.
    if (board.pins.length === 4 && ["A1", "A2", "B1", "B2"].every(id => board.pins.some(p => p.id === id)))
        return closed ? [["A1", "B1"]] : [];
    const named = (pattern: RegExp) => board.pins.find(p => [p.id, p.label, ...p.aliases].some(s => pattern.test(s)));
    const com = named(/^(COM|C|2)$/i) ?? (board.pins.length === 3 ? board.pins[1] : undefined);
    const no = named(/^(NO|1)$/i) ?? (board.pins.length === 3 ? board.pins[0] : undefined);
    const nc = named(/^(NC|3)$/i) ?? (board.pins.length === 3 ? board.pins[2] : undefined);
    if (com && no && nc) return [[com.id, actuated ? no.id : nc.id]];
    return closed && board.pins.length >= 2 ? [[board.pins[0]!.id, board.pins[1]!.id]] : [];
}
export const simulation: PartSimulationModel = {
    connections: contacts,
    stamp({ board, input, resistor }) {
        for (const [a, b] of contacts(board, input)) resistor(a, b, 0.1);
    },
    readout({ board, input }) {
        const selected = contacts(board, input)[0];
        const spdt = board.pins.some(p => p.id === "COM") && board.pins.some(p => p.id === "NC");
        return { boardId: board.id, status: selected ? "closed" : "open", active: Boolean(input.switchClosed[board.id]),
            detail: spdt ? `COM → ${selected?.[1] ?? "open"}` : selected ? "CLOSED" : "OPEN" };
    },
    continuity: contacts,
};
