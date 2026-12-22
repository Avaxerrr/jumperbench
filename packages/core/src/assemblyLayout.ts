import { cadReferenceSchema } from "./cadReference.js";
import { getPartDefinition } from "./parts/registry.js";
import type { MechanicalPreset } from "./parts/types.js";
import type { ComputedDiagram } from "./router.js";
import type { NormalizedBoard } from "./schema.js";

export interface BoardSettings {
  width: number; depth: number; thickness: number; pitch: number; columns: number; rows: number;
  caseWidth: number; caseDepth: number; caseHeight: number; standoff: number;
}
export const limits: Record<keyof BoardSettings, [number, number]> = {
  width: [10, 500], depth: [10, 500], thickness: [0.2, 10], pitch: [1, 10],
  columns: [1, 100], rows: [1, 100], caseWidth: [10, 1000], caseDepth: [10, 1000],
  caseHeight: [1, 500], standoff: [0, 100],
};
export type Model = MechanicalPreset["model"];
export const models: Record<Model, string> = {
  controller: "Controller", display: "Display", module: "PCB module", header: "Header",
  resistor: "Resistor", diode: "Diode", fuse: "Fuse", led: "LED", transistor: "Transistor",
  capacitor: "Capacitor", ceramic: "Ceramic capacitor", button: "Button", box: "Custom block",
  brushless: "Brushless motor", "barrel-jack": "DC barrel jack", to220: "TO-220",
  rotary: "Rotary potentiometer", trimmer: "Trimmer",
};
export interface Placement extends MechanicalPreset {
  lift: number;
  // Body centre from board centre. +X right, +Y towards the top row, in mm.
  x: number; y: number; angle: number; excluded: boolean;
}
// These fields change the geometry or mounting dimensions covered by a measurement.
export const measuredPlacementFields = ["model", "width", "depth", "height", "lift"] as const;
export interface Part extends Placement {
  id: string; name: string; value?: string; hint?: string; contacts: number; leadSpan?: number;
}
export interface Layout {
  board: BoardSettings;
  edits: Record<string, Partial<Placement>>;
}
export const round = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const span = (count: number, pitch: number) => (count - 1) * pitch;
export const capacity = (size: number, pitch: number) => Math.max(1, Math.floor(size / pitch));
export const gridOffset = (size: number, pitch: number, count: number) => round((size - span(count, pitch)) / 2);

export function defaultLayout(title: string, description = ""): Layout {
  const dimensions = title.match(/\b(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)\s*mm\b/i);
  const width = clamp(Number(dimensions?.[1] ?? 50), 10, 500);
  const depth = clamp(Number(dimensions?.[2] ?? 70), 10, 500);
  const grid = description.match(/\bA\s*[-–—]\s*([A-Z])\b.{0,50}?\b0?1\s*[-–—]\s*(\d{1,3})\b/);
  const pitch = 2.54;
  return { board: { width, depth, pitch, thickness: 1.6,
    columns: Math.min(100, capacity(width, pitch), grid ? grid[1]!.charCodeAt(0) - 64 : Infinity),
    rows: Math.min(100, capacity(depth, pitch), grid ? Math.max(1, Number(grid[2])) : Infinity),
    caseWidth: width + 6, caseDepth: depth + 6, caseHeight: 25, standoff: 3 }, edits: {} };
}

export function updateBoard(current: BoardSettings, field: keyof BoardSettings, value: number): BoardSettings {
  const [min, max] = limits[field];
  if (!Number.isFinite(value)) return current;
  const board = { ...current, [field]: round(clamp(value, min, max)) };
  board.columns = Math.min(Math.round(board.columns), capacity(board.width, board.pitch));
  board.rows = Math.min(Math.round(board.rows), capacity(board.depth, board.pitch));
  return board;
}

export function restoreLayout(defaults: Layout, raw: string): Layout {
  const parsed = JSON.parse(raw);
  const record = (v: unknown) => v !== null && typeof v === "object" && !Array.isArray(v);
  if (parsed?.version !== 1 || !record(parsed.board) || !record(parsed.edits))
    throw Error("Expected a JumperBench 3D layout.");
  let board = defaults.board;
  for (const field of Object.keys(limits) as (keyof BoardSettings)[]) board = updateBoard(board, field, parsed.board[field]);
  const edits: Layout["edits"] = Object.create(null);
  for (const [id, data] of Object.entries(parsed.edits)) {
    if (!data || typeof data !== "object") continue;
    const input = data as Partial<Placement>, patch: Partial<Placement> = {};
    for (const k of ["x", "y", "width", "depth", "height", "lift"] as const) {
      const v = input[k];
      if (typeof v === "number" && Number.isFinite(v))
        patch[k] = clamp(v, k === "x" || k === "y" ? -500 : k === "lift" ? 0 : 0.1, 500);
    }
    if (input.angle !== undefined && [0, 90, 180, 270].includes(input.angle)) patch.angle = input.angle;
    if (typeof input.model === "string" && Object.hasOwn(models, input.model)) patch.model = input.model;
    if (typeof input.excluded === "boolean") patch.excluded = input.excluded;
    // Preserve source labels and connector positions when moving layouts between viewer and MCP.
    Object.assign(patch, cadReferenceSchema.parse(input));
    edits[id] = patch;
  }
  return { board, edits };
}

// Only interpret explicit hole pairs/ranges. A lone designator like R12 or Q2 isn't a location.
export function holeHints(text: string, board: BoardSettings) {
  const holes: { col: number; row: number }[] = [];
  for (const m of text.matchAll(/\b([A-Z])(\d{2,3})\b(?:\s*[-–—]\s*([A-Z])?(\d{2,3})\b)?/g)) {
    holes.push({ col: m[1]!.charCodeAt(0) - 64, row: Number(m[2]) });
    if (m[4]) holes.push({ col: (m[3] ?? m[1])!.charCodeAt(0) - 64, row: Number(m[4]) });
  }
  if (holes.length < 2 || holes.some(h => h.col > board.columns || h.row > board.rows || !h.row)) return null;
  const cols = holes.map(h => h.col), rows = holes.map(h => h.row);
  const x1 = Math.min(...cols), x2 = Math.max(...cols), y1 = Math.min(...rows), y2 = Math.max(...rows);
  return { x: round((x1 + x2 - board.columns - 1) * board.pitch / 2),
    y: round((y1 + y2 - board.rows - 1) * board.pitch / 2),
    dx: (x2 - x1) * board.pitch, dy: (y2 - y1) * board.pitch };
}

function estimate(b: NormalizedBoard, hint: ReturnType<typeof holeHints>, pitch: number): MechanicalPreset {
  const preset = getPartDefinition(b)?.mechanical;
  const dimensions = typeof preset === "function" ? preset(b) : preset;
  if (dimensions) return dimensions;
  if (hint && (!hint.dx || !hint.dy) && b.pins.length <= 12 &&
      Math.abs(hint.dx + hint.dy - (b.pins.length - 1) * pitch) < 0.01)
    return { model: "header", width: Math.max(hint.dx, hint.dy) + pitch, depth: pitch, height: 6 };
  return { model: "module", width: Math.max(10, (hint?.dx ?? 12) + 3),
    depth: Math.max(12, (hint?.dy ?? 12) + 3), height: 5 };
}

export function footprint(p: Placement) {
  return p.angle % 180 ? { w: p.depth, d: p.width } : { w: p.width, d: p.depth };
}

export function placeParts(computed: ComputedDiagram, layout: Layout): Part[] {
  const { board, edits } = layout;
  let left = -board.width / 2 + 2, back = board.depth / 2 - 2, rowDepth = 0;
  const parts = [...computed.boards].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
  return parts.map(({ board: b }) => {
    const hint = holeHints(b.subtitle ?? "", board);
    const preset = estimate(b, hint, board.pitch);
    const vertical = hint && hint.dy > hint.dx && ["resistor", "diode", "fuse", "header"].includes(preset.model);
    const angle = ((b.rotation ?? 0) + (vertical ? 90 : 0)) % 360;
    const part: Part = { lift: 0, ...preset, id: b.id, name: b.name, value: b.value,
      leadSpan: hint ? Math.max(hint.dx, hint.dy) : undefined,
      hint: hint ? b.subtitle : undefined, contacts: b.pins.length, x: hint?.x ?? 0, y: hint?.y ?? 0,
      angle, excluded: false };
    if (!hint) {
      const { w, d } = footprint(part);
      if (rowDepth && left + w > board.width / 2 - 1) {
        left = -board.width / 2 + 2; back -= rowDepth + 2; rowDepth = 0;
      }
      part.x = round(left + w / 2); part.y = round(back - d / 2);
      rowDepth = Math.max(rowDepth, d); left += w + 2;
    }
    return { ...part, ...(Object.hasOwn(edits, b.id) ? edits[b.id] : {}) };
  });
}

export function inspectFit(board: BoardSettings, parts: Part[]) {
  const active = parts.filter(p => !p.excluded);
  const issues: { text: string; ids: string[] }[] = [];
  let halfX = board.width / 2, halfY = board.depth / 2, above = 0;
  const top = board.standoff + board.thickness;
  const boxes = active.map(p => ({ ...footprint(p), p }));
  for (const [i, { p, w, d }] of boxes.entries()) {
    const x = Math.abs(p.x) + w / 2, y = Math.abs(p.y) + d / 2, h = p.lift + p.height;
    halfX = Math.max(x, halfX); halfY = Math.max(y, halfY); above = Math.max(above, h);
    const warn = (text: string) => issues.push({ text: p.name + " " + text, ids: [p.id] });
    if (x > board.width / 2 + 1e-6 || y > board.depth / 2 + 1e-6) warn("extends past the board");
    if (x > board.caseWidth / 2 + 1e-6 || y > board.caseDepth / 2 + 1e-6) warn("crosses a case wall");
    if (h + top > board.caseHeight + 1e-6) warn("exceeds lid height");
    for (let j = 0; j < i; j++) {
      const { p: q, w: qw, d: qd } = boxes[j]!;
      if (Math.abs(p.x - q.x) < (w + qw) / 2 - 1e-6 && Math.abs(p.y - q.y) < (d + qd) / 2 - 1e-6 &&
          p.lift < q.lift + q.height - 1e-6 && q.lift < h - 1e-6)
        issues.push({ text: p.name + " overlaps " + q.name, ids: [p.id, q.id] });
    }
  }
  if (board.width > board.caseWidth || board.depth > board.caseDepth || top > board.caseHeight)
    issues.unshift({ text: "Board exceeds the inside of the case", ids: [] });
  return { issues, width: round(2 * halfX), depth: round(2 * halfY), height: round(top + above),
    lid: round(board.caseHeight - top - above), side: round(board.caseWidth / 2 - halfX),
    end: round(board.caseDepth / 2 - halfY) };
}
