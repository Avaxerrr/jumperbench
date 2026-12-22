import { generateUniqueBoardId, removeBoardsFromSpec } from "./circuitActions.js";
import type { BoardSpec, WireSpec, WiringSpecInput } from "./schema.js";
import type { ComputedDiagram } from "./router.js";
import type { Point } from "./layout.js";

export type ComponentCommand = "copy" | "cut" | "paste" | "duplicate" | "rotate" | "rotateBack";

export interface ComponentClip {
  parts: { spec: BoardSpec; offset: Point }[];
  wires: { spec: WireSpec; fromBoardId: string; fromPinId: string; toBoardId: string; toPinId: string }[];
  origin: Point;
  size: { width: number; height: number };
}

// Freeze auto-placed neighbours so a change in the anchor board cannot move the whole sheet.
function drawingPositions(computed: ComputedDiagram): Record<string, Point> {
  return Object.fromEntries(computed.boards.map(({ board, rect }) => [board.id, { x: rect.x, y: rect.y }]));
}

export function copyParts(spec: WiringSpecInput, computed: ComputedDiagram, ids: Set<string>,
  colors: Record<string, string>): ComponentClip | null {
  const positions = drawingPositions(computed);
  const selected = spec.boards.filter(part => ids.has(part.id));
  if (!selected.length) return null;
  const origin = { x: Math.min(...selected.map(part => positions[part.id]!.x)),
    y: Math.min(...selected.map(part => positions[part.id]!.y)) };
  const parts = selected.map(part => {
    const { x, y } = positions[part.id]!;
    return { spec: part, offset: { x: x - origin.x, y: y - origin.y } };
  });
  // Raw specifications preserve user values. Normalized endpoints resolve aliases and ':' references.
  const wires = computed.diagram.wires.flatMap((wire, index) => {
    const { fromBoardId, fromPinId, toBoardId, toPinId } = wire;
    if (!ids.has(fromBoardId) || !ids.has(toBoardId)) return [];
    const raw = spec.wires![index]!;
    return [{ spec: { ...raw, color: colors[wire.stableKey] ?? raw.color }, fromBoardId, fromPinId, toBoardId, toPinId }];
  });
  const bounds = computed.boards.filter(p => ids.has(p.board.id));
  const size = {
    width: Math.max(...bounds.map(p => p.rect.x + p.rect.width)) - origin.x,
    height: Math.max(...bounds.map(p => p.rect.y + p.rect.height)) - origin.y,
  };
  return structuredClone({ parts, wires, origin, size });
}

// Slide the selection as one rectangle. Jump to the next free edge instead of
// scanning empty grid cells, even when duplicating a large rotated assembly.
function freeOrigin(computed: ComputedDiagram, clip: ComponentClip, at?: Point): Point {
  const start = at ? { x: Math.round(at.x / 10) * 10, y: Math.round(at.y / 10) * 10 } : clip.origin;
  const gap = 20;
  const { width, height } = clip.size;
  const horizontal: [number, number][] = [], vertical: [number, number][] = [];
  for (const { rect } of computed.boards) {
    const left = rect.x - width - gap, right = rect.x + rect.width + gap;
    const top = rect.y - height - gap, bottom = rect.y + rect.height + gap;
    if (start.y > top && start.y < bottom) horizontal.push([left, right]);
    if (start.x > left && start.x < right) vertical.push([top, bottom]);
  }
  function shift(intervals: [number, number][], pos: number, sign: 1 | -1) {
    let distance = 0;
    const ranges = intervals.map(([low, high]) => sign === 1 ? [low - pos, high - pos] as const
      : [pos - high, pos - low] as const);
    for (const [from, to] of ranges.sort((a, b) => a[0] - b[0])) {
      if (distance <= from) break;
      if (distance < to) distance = Math.ceil(to / 10) * 10;
    }
    return distance * sign;
  }
  const offsets = ([1, -1] as const).flatMap(sign => {
    return [{ x: shift(horizontal, start.x, sign), y: 0 }, { x: 0, y: shift(vertical, start.y, sign) }];
  });
  const best = offsets.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0]!;
  return { x: start.x + best.x, y: start.y + best.y };
}

export function pasteParts(spec: WiringSpecInput, computed: ComputedDiagram, clip: ComponentClip, at?: Point) {
  const positions = drawingPositions(computed);
  const boards = [...spec.boards], wires = [...(spec.wires ?? [])];
  const next = { ...spec, boards, wires };
  const ids = new Map<string, string>();
  const origin = freeOrigin(computed, clip, at);
  for (const part of clip.parts) {
    const id = generateUniqueBoardId(next, part.spec.id.slice(0, 15) + "_copy");
    ids.set(part.spec.id, id);
    boards.push({ ...part.spec, id });
    positions[id] = { x: origin.x + part.offset.x, y: origin.y + part.offset.y };
  }
  const wireIds = new Set(computed.diagram.wires.map(w => w.id));
  let n = wires.length + 1;
  for (const wire of clip.wires) {
    while (wireIds.has("w" + n)) n++;
    wires.push({ ...wire.spec, id: "w" + n++, from: ids.get(wire.fromBoardId) + "." + wire.fromPinId,
      to: ids.get(wire.toBoardId) + "." + wire.toPinId });
  }
  return { spec: next, positions, selection: new Set(ids.values()), idMap: Object.fromEntries(ids) };
}

export function cutParts(spec: WiringSpecInput, computed: ComputedDiagram, ids: Set<string>) {
  const positions = drawingPositions(computed);
  for (const id of ids) delete positions[id];
  return { spec: removeBoardsFromSpec(spec, [...ids]), positions, selection: new Set<string>() };
}

export function rotateParts(spec: WiringSpecInput, computed: ComputedDiagram, ids: Set<string>, clockwise: boolean) {
  return rotateSelection(spec, computed, ids, clockwise ? 90 : 270);
}

export function rotateSelection(spec: WiringSpecInput, computed: ComputedDiagram, ids: Set<string>, degrees: 90 | 180 | 270) {
  const positions = drawingPositions(computed);
  const parts = computed.boards.filter(p => ids.has(p.board.id));
  const left = Math.min(...parts.map(p => p.rect.x)), top = Math.min(...parts.map(p => p.rect.y));
  const right = Math.max(...parts.map(p => p.rect.x + p.rect.width));
  const bottom = Math.max(...parts.map(p => p.rect.y + p.rect.height));
  // Round each half-size independently so four quarter turns never drift a pixel.
  const delta = Math.floor((right - left) / 2) - Math.floor((bottom - top) / 2);
  const x = left + delta, y = top - delta;
  for (const { board, rect } of parts) {
    positions[board.id] = degrees === 180
      ? { x: left + right - rect.x - rect.width, y: top + bottom - rect.y - rect.height }
      : degrees === 90
      ? { x: x + bottom - rect.y - rect.height, y: y + rect.x - left }
      : { x: x + rect.y - top, y: y + right - rect.x - rect.width };
  }
  const boards = spec.boards.map(board => ids.has(board.id) ? { ...board,
    rotation: (((board.rotation ?? 0) + degrees) % 360) as BoardSpec["rotation"] } : board);
  return { spec: { ...spec, boards }, positions };
}

/** Absolute angles keep each part at its own center, unlike a group rotation. */
export function setPartRotations(spec: WiringSpecInput, computed: ComputedDiagram,
  angles: Map<string, NonNullable<BoardSpec["rotation"]>>) {
  const positions = drawingPositions(computed);
  for (const { board, rect } of computed.boards) {
    const target = angles.get(board.id);
    if (target === undefined || target % 180 === (board.rotation ?? 0) % 180) continue;
    const delta = Math.floor(rect.width / 2) - Math.floor(rect.height / 2);
    positions[board.id] = { x: rect.x + delta, y: rect.y - delta };
  }
  const boards = spec.boards.map(board => angles.has(board.id) ? { ...board, rotation: angles.get(board.id) } : board);
  return { spec: { ...spec, boards }, positions };
}
