import { z } from "zod";
import {
  computeDiagram, copyParts, normalizeWiringSpec, pasteParts, rotateSelection, setPartRotations,
  type BoardSpec, type WiringSpecInput,
} from "@jumperbench/core";
import { RevisionConflict, type DiagramLayoutEdit, type DiagramSnapshot, type DiagramStateStore } from "./store.js";

const ids = z.array(z.string().min(1)).min(1).refine(list => new Set(list).size === list.length,
  "Select each component only once.");
const duplicateBoards = z.strictObject({
  ids, includeInternalWires: z.boolean().optional(),
  at: z.strictObject({ x: z.int(), y: z.int() }).optional().describe("Top left in canvas pixels."),
});
const selection = z.object({
  rotateBoards: z.strictObject({ ids, degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]) })
    .optional().describe("Turn selection together clockwise, relative to current angles."),
  duplicateBoards: duplicateBoards.optional(),
  copyFromDiagram: duplicateBoards.extend({ diagramId: z.string().min(1), expectedRevision: z.int().positive() }).optional(),
});
export const selectionFields = selection.shape;

function checkIds(spec: WiringSpecInput, boardIds: string[]) {
  const available = new Set(spec.boards.map(b => b.id));
  for (const id of boardIds) if (!available.has(id)) throw Error("Unknown component in selection: " + id);
}

export async function editSelection(store: DiagramStateStore, base: DiagramSnapshot, input: WiringSpecInput,
  { rotateBoards, duplicateBoards, copyFromDiagram }: z.infer<typeof selection>,
  angles: Map<string, NonNullable<BoardSpec["rotation"]>>, changes: string[]) {
  let spec = input;
  let layout: DiagramLayoutEdit | undefined;
  let copied: { boardIds: Record<string, string>; wireIds: string[] } | undefined;
  const previousPositions = base.savedState?.boardPositions;
  const drawing = () => computeDiagram(normalizeWiringSpec(spec),
    { boardPositionOverrides: layout?.positions ?? previousPositions });

  if (duplicateBoards && copyFromDiagram) throw Error("Choose duplicateBoards or copyFromDiagram per edit.");
  if (rotateBoards?.ids.some(id => angles.has(id))) throw Error("Choose one rotation per component.");
  for (const board of spec.boards) if ((board.rotation ?? 0) === angles.get(board.id)) angles.delete(board.id);
  if (angles.size) {
    const result = setPartRotations(spec, drawing(), angles);
    spec = result.spec;
    layout = { positions: result.positions, previousPositions };
  }
  if (rotateBoards) {
    checkIds(spec, rotateBoards.ids);
    const result = rotateSelection(spec, drawing(), new Set(rotateBoards.ids), rotateBoards.degrees);
    spec = result.spec;
    layout = { positions: result.positions, previousPositions };
    changes.push(`rotated ${rotateBoards.ids.join(", ")} by ${rotateBoards.degrees}°`);
  }

  const copy = duplicateBoards ?? copyFromDiagram;
  if (copy) {
    let source = base;
    if (copyFromDiagram) {
      if (copyFromDiagram.diagramId === base.diagramId) throw Error("Use duplicateBoards for the current diagram.");
      const other = await store.getSnapshot(copyFromDiagram.diagramId);
      if (!other) throw Error("Unknown source diagram: " + copyFromDiagram.diagramId);
      if (other.revision !== copyFromDiagram.expectedRevision) throw new RevisionConflict(other);
      source = other;
    }
    const sourceSpec = copyFromDiagram ? source.spec : spec;
    checkIds(sourceSpec, copy.ids);
    const destination = drawing();
    const origin = copyFromDiagram ? computeDiagram(normalizeWiringSpec(sourceSpec),
      { boardPositionOverrides: source.savedState?.boardPositions }) : destination;
    const clip = copyParts(sourceSpec, origin, new Set(copy.ids), source.savedState?.colorOverrides ?? {})!;
    if (copy.includeInternalWires === false) clip.wires = [];
    const result = pasteParts(spec, destination, clip, copy.at);
    spec = result.spec;
    layout = { positions: result.positions, previousPositions, copySource: source };
    copied = { boardIds: result.idMap, wireIds: result.spec.wires.slice(destination.diagram.wires.length).map(w => w.id!) };
    changes.push(`copied ${Object.entries(copied.boardIds).map(([from, to]) => from + " → " + to).join(", ")} with ${clip.wires.length} internal wire(s)`);
  }
  return { spec, layout, copied };
}
