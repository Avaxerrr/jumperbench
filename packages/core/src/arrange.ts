import type { Point, PositionedBoard } from "./layout.js";
import { getDrawingBounds } from "./layout.js";
import { getCanvasDrawingBounds, getCanvasGroupBounds } from "./canvasGroups.js";
import type { CanvasGroup } from "./schema.js";

export type Arrangement = "grid" | "row" | "column" | "auto";

/** Arrange measured parts without overlaps, keeping catalog order and terminal clearance. */
export function arrangeBoards(
  boards: readonly PositionedBoard[],
  mode: Exclude<Arrangement, "auto"> = "grid",
): Record<string, Point> {
  if (!boards.length) return {};
  const columns = mode === "row" ? boards.length : mode === "column" ? 1 : Math.ceil(Math.sqrt(boards.length));
  const rows = Math.ceil(boards.length / columns);
  const widths = Array<number>(columns).fill(0);
  const heights = Array<number>(rows).fill(0);
  // Include protruding sockets and leads as well as the measured body.
  const bounds = boards.map(({ rect, pins }) => {
    const left = Math.min(rect.x, ...pins.map(p => p.x - (p.connector?.width ?? 10) / 2));
    const right = Math.max(rect.x + rect.width, ...pins.map(p => p.x + (p.connector?.width ?? 10) / 2));
    const top = Math.min(rect.y, ...pins.map(p => p.y - (p.connector?.height ?? 10) / 2));
    const bottom = Math.max(rect.y + rect.height, ...pins.map(p => p.y + (p.connector?.height ?? 10) / 2));
    return { width: right - left, height: bottom - top, dx: rect.x - left, dy: rect.y - top };
  });
  bounds.forEach((b, i) => {
    widths[i % columns] = Math.max(widths[i % columns]!, b.width);
    heights[Math.floor(i / columns)] = Math.max(heights[Math.floor(i / columns)]!, b.height);
  });
  const offsets = (sizes: number[]) => {
    let cursor = 80;
    return sizes.map(size => { const value = cursor; cursor += Math.ceil(size / 10) * 10 + 100; return value; });
  };
  const xs = offsets(widths), ys = offsets(heights);
  return Object.fromEntries(boards.map((b, i) => [b.board.id, {
    x: Math.ceil((xs[i % columns]! + bounds[i]!.dx) / 10) * 10,
    y: Math.ceil((ys[Math.floor(i / columns)]! + bounds[i]!.dy) / 10) * 10,
  }]));
}

/**
 * Arrange only the chosen parts near their current location. Other parts remain
 * fixed; if the new occupied rectangle would meet one, move the arranged block
 * below the obstruction. Positions include socket clearance and remain on-grid.
 */
export function arrangeSelectedBoards(
  boards: readonly PositionedBoard[],
  boardIds: ReadonlySet<string>,
  mode: Exclude<Arrangement, "auto"> = "grid",
  canvasGroups: readonly CanvasGroup[] = [],
): Record<string, Point> {
  const targets = boards.filter(board => boardIds.has(board.board.id));
  if (!targets.length) return {};
  const moves = arrangeBoards(targets, mode);
  // A selected frame moves as a whole; its heading and padding need the same
  // clearance as its components. Partial member selections remain component edits.
  const movingGroups = canvasGroups.filter(group => group.boardIds.every(id => boardIds.has(id)));
  const originalBounds = getCanvasDrawingBounds(targets, [], movingGroups);
  const translated = targets.map(board => {
    const position = moves[board.board.id]!;
    const dx = position.x - board.rect.x, dy = position.y - board.rect.y;
    return {
      ...board,
      rect: { ...board.rect, x: position.x, y: position.y },
      pins: board.pins.map(pin => ({ ...pin, x: pin.x + dx, y: pin.y + dy })),
    };
  });
  const arrangedBounds = getCanvasDrawingBounds(translated, [], movingGroups);
  const dx = Math.round((originalBounds.x - arrangedBounds.x) / 10) * 10;
  let dy = Math.round((originalBounds.y - arrangedBounds.y) / 10) * 10;
  const obstacles = boards.filter(board => !boardIds.has(board.board.id)).map(board => getDrawingBounds([board]));
  for (const group of canvasGroups) {
    if (group.boardIds.some(id => boardIds.has(id))) continue;
    const bounds = getCanvasGroupBounds(group, boards);
    if (bounds) obstacles.push(bounds);
  }
  const clearance = 40;
  // Every iteration passes at least one obstacle's bottom edge, so this terminates
  // even when the original selection is completely surrounded by other parts.
  for (let attempt = 0; attempt <= obstacles.length; attempt++) {
    const x = arrangedBounds.x + dx, y = arrangedBounds.y + dy;
    const collisions = obstacles.filter(other => x < other.x + other.width + clearance
      && x + arrangedBounds.width + clearance > other.x
      && y < other.y + other.height + clearance
      && y + arrangedBounds.height + clearance > other.y);
    if (!collisions.length) break;
    const nextY = Math.max(...collisions.map(other => other.y + other.height + clearance));
    dy += Math.ceil((nextY - y) / 10) * 10;
  }
  return Object.fromEntries(Object.entries(moves).map(([id, position]) => [id, {
    x: position.x + dx,
    y: position.y + dy,
  }]));
}
