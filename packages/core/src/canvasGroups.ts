import { CanvasGroupSchema, normalizeWiringSpec, type CanvasGroup, type WiringSpecInput } from "./schema.js";
import { getDrawingBounds, type Point, type PositionedBoard, type Rect } from "./layout.js";

/** Creating/updating a frame explicitly transfers chosen members out of other frames. */
export function setCanvasGroupInSpec(spec: WiringSpecInput, input: CanvasGroup): WiringSpecInput {
  const group = CanvasGroupSchema.parse(input);
  group.boardIds = [...new Set(group.boardIds)];
  const members = new Set(group.boardIds);
  const groups = (spec.canvasGroups ?? []).filter(item => item.id !== group.id)
    .map(item => ({ ...item, boardIds: item.boardIds.filter(id => !members.has(id)) }))
    .filter(item => item.boardIds.length > 0);
  // Keep existing frame order stable when editing it.
  const index = spec.canvasGroups?.findIndex(item => item.id === group.id) ?? -1;
  groups.splice(index < 0 ? groups.length : Math.min(index, groups.length), 0, group);
  const next = { ...spec, canvasGroups: groups };
  normalizeWiringSpec(next);
  return next;
}

export function removeCanvasGroupFromSpec(spec: WiringSpecInput, id: string): WiringSpecInput {
  if (!spec.canvasGroups?.some(group => group.id === id)) return spec;
  return { ...spec, canvasGroups: spec.canvasGroups.filter(group => group.id !== id) };
}

export const CANVAS_GROUP_PADDING = 28;
export const CANVAS_GROUP_HEADER = 30;
export function getCanvasGroupBounds(group: CanvasGroup, boards: readonly PositionedBoard[], offsets?: Record<string, Point> | null): Rect | null {
  const members = new Set(group.boardIds);
  const positioned = boards.filter(board => members.has(board.board.id)).map(board => {
    const offset = offsets?.[board.board.id];
    return !offset ? board : { ...board,
      rect: { ...board.rect, x: board.rect.x + offset.x, y: board.rect.y + offset.y },
      pins: board.pins.map(pin => ({ ...pin, x: pin.x + offset.x, y: pin.y + offset.y })) };
  });
  if (!positioned.length) return null;
  const rect = getDrawingBounds(positioned);
  return { x: rect.x - CANVAS_GROUP_PADDING, y: rect.y - CANVAS_GROUP_PADDING - CANVAS_GROUP_HEADER,
    width: Math.max(200, rect.width + CANVAS_GROUP_PADDING * 2), height: rect.height + CANVAS_GROUP_PADDING * 2 + CANVAS_GROUP_HEADER };
}

/** Include frame headers and padding when fitting or exporting the circuit. */
export function getCanvasDrawingBounds(boards: readonly PositionedBoard[], wires: readonly { points: Point[] }[], groups: readonly CanvasGroup[] = []): Rect {
  const bounds = getDrawingBounds(boards, wires);
  let x = bounds.x, y = bounds.y, right = bounds.x + bounds.width, bottom = bounds.y + bounds.height;
  for (const group of groups) {
    const rect = getCanvasGroupBounds(group, boards);
    if (!rect) continue;
    x = Math.min(x, rect.x); y = Math.min(y, rect.y);
    right = Math.max(right, rect.x + rect.width); bottom = Math.max(bottom, rect.y + rect.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}
