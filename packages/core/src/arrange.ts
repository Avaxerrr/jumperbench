import type { Point, PositionedBoard } from "./layout.js";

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
