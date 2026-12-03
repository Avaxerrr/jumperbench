import type { NormalizedDiagram, NormalizedWire } from "./schema.js";
import type { BoardPlacementResult, Point, PositionedBoard, PositionedPin, Rect } from "./layout.js";
import { DEFAULT_LAYOUT_METRICS, layoutBoards } from "./layout.js";
import { resolveBoardSilhouette } from "./boardSilhouettes.js";
import type { SafetyIssue } from "./safety.js";
import { runSafetyChecks } from "./safety.js";

export interface RoutedWire {
  wire: NormalizedWire;
  points: Point[];
  /** Smooth rounded-corner SVG path data */
  pathD: string;
  /** Midpoint along the route for badges/labels */
  labelPoint: Point;
  /** Perpendicular crossing points with other nets */
  crossings: Point[];
  /** Number of 90-degree bends */
  bends: number;
}

export interface JunctionPoint {
  pinRef: string;
  x: number;
  y: number;
  wireIds: string[];
}

export interface ComputedDiagram {
  diagram: NormalizedDiagram;
  boards: PositionedBoard[];
  pinPositions: Map<string, PositionedPin>;
  wires: RoutedWire[];
  junctions: JunctionPoint[];
  issues: SafetyIssue[];
  width: number;
  height: number;
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  wireId: string;
  netKeys: Set<string>;
}

const OBSTACLE_PAD = 8;
const TRACK_STEP = 14;
const CORNER_RADIUS = 6;

function snap(v: number): number {
  return Math.round(v);
}

function dedupeSorted(values: number[], minDelta = 3): number[] {
  const sorted = [...values].map(snap).sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || v - out[out.length - 1]! >= minDelta) {
      out.push(v);
    }
  }
  return out;
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: Rect,
): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);

  if (maxX <= rect.x || minX >= rect.x + rect.width) return false;
  if (maxY <= rect.y || minY >= rect.y + rect.height) return false;
  return true;
}

interface WireEndpointStub {
  pinX: number;
  pinY: number;
  fanX: number;
  fanY: number;
  stubX: number;
  stubY: number;
  dx: number;
  dy: number;
}

/**
 * Computes direct-from-contact fan-out points when multiple wires share a terminal pin.
 * Wires radiate cleanly straight out of the contact ring into distinct parallel lanes
 * instead of piggybacking onto another wire in mid-air.
 */
function computeEndpointStubs(
  diagram: NormalizedDiagram,
  placement: BoardPlacementResult,
): Map<string, { from: WireEndpointStub; to: WireEndpointStub }> {
  // Group attached wire endpoints per pinRef
  const attachments = new Map<
    string,
    Array<{ wireId: string; end: "from" | "to"; otherX: number; otherY: number }>
  >();

  for (const wire of diagram.wires) {
    const fPos = placement.pinPositions.get(wire.fromRef)!;
    const tPos = placement.pinPositions.get(wire.toRef)!;

    const fArr = attachments.get(wire.fromRef) ?? [];
    fArr.push({ wireId: wire.id, end: "from", otherX: tPos.x, otherY: tPos.y });
    attachments.set(wire.fromRef, fArr);

    const tArr = attachments.get(wire.toRef) ?? [];
    tArr.push({ wireId: wire.id, end: "to", otherX: fPos.x, otherY: fPos.y });
    attachments.set(wire.toRef, tArr);
  }

  const endpointMap = new Map<string, WireEndpointStub>();

  for (const [pinRef, list] of attachments) {
    const pos = placement.pinPositions.get(pinRef)!;
    const isHorizPin = pos.dx !== 0;

    // Sort by opposite endpoint coordinate so upper/left wires fan upper/left without crossing
    list.sort((a, b) =>
      isHorizPin ? a.otherY - b.otherY : a.otherX - b.otherX,
    );

    const count = list.length;
    const spreadStep = count > 2 ? 9 : 10;

    list.forEach((item, rank) => {
      const offset = count === 1 ? 0 : Math.round((rank - (count - 1) / 2) * spreadStep);
      const fanDist = count === 1 ? 0 : 12;
      const stubDist = DEFAULT_LAYOUT_METRICS.stubLength + (count > 1 ? 4 : 0);

      const fanX = isHorizPin ? pos.x + pos.dx * fanDist : pos.x + offset;
      const fanY = isHorizPin ? pos.y + offset : pos.y + pos.dy * fanDist;
      const stubX = isHorizPin ? pos.x + pos.dx * stubDist : pos.x + offset;
      const stubY = isHorizPin ? pos.y + offset : pos.y + pos.dy * stubDist;

      endpointMap.set(`${item.wireId}:${item.end}`, {
        pinX: pos.x,
        pinY: pos.y,
        fanX,
        fanY,
        stubX,
        stubY,
        dx: pos.dx,
        dy: pos.dy,
      });
    });
  }

  const result = new Map<string, { from: WireEndpointStub; to: WireEndpointStub }>();
  for (const wire of diagram.wires) {
    result.set(wire.id, {
      from: endpointMap.get(`${wire.id}:from`)!,
      to: endpointMap.get(`${wire.id}:to`)!,
    });
  }
  return result;
}

function buildRoutingGrid(
  placement: BoardPlacementResult,
  diagram: NormalizedDiagram,
  endpointStubs: Map<string, { from: WireEndpointStub; to: WireEndpointStub }>,
): { xs: number[]; ys: number[]; obstacles: Rect[] } {
  const rawXs: number[] = [];
  const rawYs: number[] = [];
  const obstacles: Rect[] = [];

  // Canvas outer perimeter tracks (2 lanes on each outer edge)
  rawXs.push(18, 32, placement.width - 32, placement.width - 18);
  rawYs.push(18, 32, placement.height - 32, placement.height - 18);

  const boardXEdges: number[] = [];
  const boardYEdges: number[] = [];

  const TOP_PROTRUSION_SILHOUETTES = new Set([
    "seeed-xiao",
    "esp32-c3-supermini",
    "esp32-s3",
    "esp32-devkit",
    "arduino-uno",
    "arduino-nano",
    "rpi-pico",
  ]);
  const BOT_PROTRUSION_SILHOUETTES = new Set(["esp32-s3", "esp32-devkit"]);

  for (const pb of placement.boards) {
    const r = pb.rect;
    const silId = resolveBoardSilhouette(pb.board);
    const topPad = TOP_PROTRUSION_SILHOUETTES.has(silId) ? OBSTACLE_PAD + 14 : OBSTACLE_PAD;
    const botPad = BOT_PROTRUSION_SILHOUETTES.has(silId) ? OBSTACLE_PAD + 10 : OBSTACLE_PAD;
    obstacles.push({
      x: r.x - OBSTACLE_PAD,
      y: r.y - topPad,
      width: r.width + OBSTACLE_PAD * 2,
      height: r.height + topPad + botPad,
    });

    const leftLine = r.x - DEFAULT_LAYOUT_METRICS.stubLength;
    const rightLine = r.x + r.width + DEFAULT_LAYOUT_METRICS.stubLength;
    const topLine = r.y - Math.max(DEFAULT_LAYOUT_METRICS.stubLength, topPad + 6);
    const bottomLine = r.y + r.height + Math.max(DEFAULT_LAYOUT_METRICS.stubLength, botPad + 6);

    rawXs.push(leftLine, rightLine);
    rawYs.push(topLine, bottomLine);
    boardXEdges.push(leftLine, rightLine);
    boardYEdges.push(topLine, bottomLine);
  }

  // Add exact per-wire fan-out stub coordinates so every wire enters/exits cleanly on its own lane
  for (const wire of diagram.wires) {
    const ep = endpointStubs.get(wire.id);
    if (ep) {
      rawXs.push(ep.from.stubX, ep.to.stubX);
      rawYs.push(ep.from.stubY, ep.to.stubY);
    }
  }

  // Fill parallel gutter tracks between board columns and rows
  const sortedBX = dedupeSorted(boardXEdges, 10);
  for (let i = 0; i < sortedBX.length - 1; i++) {
    const a = sortedBX[i]!;
    const b = sortedBX[i + 1]!;
    const span = b - a;
    if (span >= TRACK_STEP * 2 && span <= 420) {
      const lanes = Math.min(18, Math.floor(span / TRACK_STEP) - 1);
      const step = span / (lanes + 1);
      for (let k = 1; k <= lanes; k++) {
        rawXs.push(a + k * step);
      }
    }
  }

  const sortedBY = dedupeSorted(boardYEdges, 10);
  for (let i = 0; i < sortedBY.length - 1; i++) {
    const a = sortedBY[i]!;
    const b = sortedBY[i + 1]!;
    const span = b - a;
    if (span >= TRACK_STEP * 2 && span <= 260) {
      const lanes = Math.min(8, Math.floor(span / TRACK_STEP) - 1);
      const step = span / (lanes + 1);
      for (let k = 1; k <= lanes; k++) {
        rawYs.push(a + k * step);
      }
    }
  }

  // Ensure stub coordinates remain exact (tiny merge tolerance)
  const xs = dedupeSorted(rawXs, 2);
  const ys = dedupeSorted(rawYs, 2);

  return { xs, ys, obstacles };
}

function nearestIndex(arr: number[], target: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < arr.length; i++) {
    const d = Math.abs(arr[i]! - target);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function edgeKey(
  dir: 0 | 1,
  a: number,
  b: number,
  fixed: number,
): string {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return `${dir}:${fixed}:${lo}:${hi}`;
}

interface MinHeapNode {
  state: number;
  f: number;
}

class MinHeap {
  private data: MinHeapNode[] = [];

  get size(): number {
    return this.data.length;
  }

  push(node: MinHeapNode): void {
    this.data.push(node);
    this.bubbleUp(this.data.length - 1);
  }

  pop(): MinHeapNode | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0]!;
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.data[parent]!.f <= this.data[idx]!.f) break;
      const tmp = this.data[parent]!;
      this.data[parent] = this.data[idx]!;
      this.data[idx] = tmp;
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const n = this.data.length;
    while (true) {
      let smallest = idx;
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      if (left < n && this.data[left]!.f < this.data[smallest]!.f) smallest = left;
      if (right < n && this.data[right]!.f < this.data[smallest]!.f) smallest = right;
      if (smallest === idx) break;
      const tmp = this.data[smallest]!;
      this.data[smallest] = this.data[idx]!;
      this.data[idx] = tmp;
      idx = smallest;
    }
  }
}

function segmentsCrossPerpendicular(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seg: Segment,
): Point | null {
  const isHorizA = y1 === y2;
  const isHorizB = seg.y1 === seg.y2;
  if (isHorizA === isHorizB) return null;

  const hx1 = isHorizA ? Math.min(x1, x2) : Math.min(seg.x1, seg.x2);
  const hx2 = isHorizA ? Math.max(x1, x2) : Math.max(seg.x1, seg.x2);
  const hy = isHorizA ? y1 : seg.y1;

  const vx = isHorizA ? seg.x1 : x1;
  const vy1 = isHorizA ? Math.min(seg.y1, seg.y2) : Math.min(y1, y2);
  const vy2 = isHorizA ? Math.max(seg.y1, seg.y2) : Math.max(y1, y2);

  if (vx > hx1 && vx < hx2 && hy > vy1 && hy < vy2) {
    return { x: vx, y: hy };
  }
  return null;
}

function simplifyOrthogonal(points: Point[]): Point[] {
  if (points.length <= 2) return points;
  const cleaned: Point[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const prev = cleaned[cleaned.length - 1]!;
    const curr = points[i]!;
    if (prev.x === curr.x && prev.y === curr.y) continue;
    if (cleaned.length >= 2) {
      const prev2 = cleaned[cleaned.length - 2]!;
      const sameX = prev2.x === prev.x && prev.x === curr.x;
      const sameY = prev2.y === prev.y && prev.y === curr.y;
      if (sameX || sameY) {
        cleaned[cleaned.length - 1] = curr;
        continue;
      }
    }
    cleaned.push(curr);
  }
  return cleaned;
}

/**
 * Generates an SVG path string with crisp rounded orthogonal corners.
 */
export function buildRoundedOrthogonalPath(points: Point[], radius = CORNER_RADIUS): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`;

  const parts: string[] = [`M ${points[0]!.x} ${points[0]!.y}`];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const next = points[i + 1]!;

    const d1x = curr.x - prev.x;
    const d1y = curr.y - prev.y;
    const d2x = next.x - curr.x;
    const d2y = next.y - curr.y;
    const len1 = Math.hypot(d1x, d1y);
    const len2 = Math.hypot(d2x, d2y);

    if (len1 < 1 || len2 < 1) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const p1x = curr.x - (d1x / len1) * r;
    const p1y = curr.y - (d1y / len1) * r;
    const p2x = curr.x + (d2x / len2) * r;
    const p2y = curr.y + (d2y / len2) * r;

    parts.push(`L ${p1x.toFixed(1)} ${p1y.toFixed(1)}`);
    parts.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`);
  }

  const last = points[points.length - 1]!;
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(" ");
}

function findMidpointOnPolyline(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0]!;

  let total = 0;
  const segLengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1]!.x - points[i]!.x, points[i + 1]!.y - points[i]!.y);
    segLengths.push(len);
    total += len;
  }

  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i]!;
    if (acc + len >= half && len > 0) {
      const t = (half - acc) / len;
      return {
        x: points[i]!.x + (points[i + 1]!.x - points[i]!.x) * t,
        y: points[i]!.y + (points[i + 1]!.y - points[i]!.y) * t,
      };
    }
    acc += len;
  }
  return points[Math.floor(points.length / 2)]!;
}

export interface ComputeDiagramOptions {
  boardPositionOverrides?: Record<string, Point>;
  /** Optional pre-computed safety issues (skips re-running safety graph checks during drag/re-layout). */
  precomputedIssues?: SafetyIssue[];
}

/**
 * Full pipeline: layout boards, route non-overlapping orthogonal wires,
 * detect fan-out junctions & crossings, and run safety guardrails.
 */
export function computeDiagram(
  diagram: NormalizedDiagram,
  options: ComputeDiagramOptions = {},
): ComputedDiagram {
  const placement = layoutBoards(
    diagram,
    DEFAULT_LAYOUT_METRICS,
    options.boardPositionOverrides,
  );
  const issues = options.precomputedIssues ?? runSafetyChecks(diagram);

  const endpointStubs = computeEndpointStubs(diagram, placement);
  const { xs, ys, obstacles } = buildRoutingGrid(placement, diagram, endpointStubs);
  const nx = xs.length;
  const ny = ys.length;

  // Precompute blocked edges (inside any padded board rectangle)
  const hBlocked = new Uint8Array(ny * Math.max(1, nx - 1));
  const vBlocked = new Uint8Array(Math.max(1, ny - 1) * nx);

  for (let yi = 0; yi < ny; yi++) {
    const y = ys[yi]!;
    for (let xi = 0; xi < nx - 1; xi++) {
      const x1 = xs[xi]!;
      const x2 = xs[xi + 1]!;
      for (const obs of obstacles) {
        if (segmentIntersectsRect(x1, y, x2, y, obs)) {
          hBlocked[yi * (nx - 1) + xi] = 1;
          break;
        }
      }
    }
  }

  for (let yi = 0; yi < ny - 1; yi++) {
    const y1 = ys[yi]!;
    const y2 = ys[yi + 1]!;
    for (let xi = 0; xi < nx; xi++) {
      const x = xs[xi]!;
      for (const obs of obstacles) {
        if (segmentIntersectsRect(x, y1, x, y2, obs)) {
          vBlocked[yi * nx + xi] = 1;
          break;
        }
      }
    }
  }

  // Flat O(1) TypedArray tracking for occupied edges and perpendicular crossings (zero heap allocations in A*)
  const hUsed = new Uint8Array(ny * Math.max(1, nx - 1));
  const vUsed = new Uint8Array(Math.max(1, ny - 1) * nx);
  const hVertexUsed = new Uint8Array(nx * ny);
  const vVertexUsed = new Uint8Array(nx * ny);
  const routedSegments: Segment[] = [];

  // Order wires shortest Manhattan distance first so local direct routes stay ultra clean
  const orderedWires = [...diagram.wires].sort((a, b) => {
    const af = placement.pinPositions.get(a.fromRef)!;
    const at = placement.pinPositions.get(a.toRef)!;
    const bf = placement.pinPositions.get(b.fromRef)!;
    const bt = placement.pinPositions.get(b.toRef)!;
    const da = Math.abs(af.stubX - at.stubX) + Math.abs(af.stubY - at.stubY);
    const db = Math.abs(bf.stubX - bt.stubX) + Math.abs(bf.stubY - bt.stubY);
    return da - db;
  });

  const routedByWireId = new Map<string, RoutedWire>();

  // Helper to route a single wire via weighted A* on (xi, yi, dir)
  const totalStates = nx * ny * 2;
  const gScore = new Float64Array(totalStates);
  const cameFrom = new Int32Array(totalStates);
  const closed = new Uint8Array(totalStates);

  for (const wire of orderedWires) {
    const ep = endpointStubs.get(wire.id)!;
    const fromStub = ep.from;
    const toStub = ep.to;
    const wireNets = new Set([wire.fromRef, wire.toRef]);

    const sx = nearestIndex(xs, fromStub.stubX);
    const sy = nearestIndex(ys, fromStub.stubY);
    const tx = nearestIndex(xs, toStub.stubX);
    const ty = nearestIndex(ys, toStub.stubY);

    const startDir: 0 | 1 = fromStub.dx !== 0 ? 0 : 1; // 0 = H, 1 = V
    const endDir: 0 | 1 = toStub.dx !== 0 ? 0 : 1;

    gScore.fill(Infinity);
    cameFrom.fill(-1);
    closed.fill(0);

    const encode = (xi: number, yi: number, d: 0 | 1) => (yi * nx + xi) * 2 + d;
    const startState = encode(sx, sy, startDir);
    const goalX = xs[tx]!;
    const goalY = ys[ty]!;

    const heap = new MinHeap();
    gScore[startState] = 0;
    heap.push({
      state: startState,
      f: Math.abs(xs[sx]! - goalX) + Math.abs(ys[sy]! - goalY),
    });

    let goalState = -1;

    const tryNeighbor = (
      nxi: number,
      nyi: number,
      ndir: 0 | 1,
      edgeIdx: number,
      currSt: number,
      currDir: 0 | 1,
      currG: number,
      cx: number,
      cy: number,
    ) => {
      const nst = encode(nxi, nyi, ndir);
      if (closed[nst]) return;

      const nxPos = xs[nxi]!;
      const nyPos = ys[nyi]!;
      let stepCost = Math.abs(nxPos - cx) + Math.abs(nyPos - cy);

      if (ndir !== currDir) {
        stepCost += 36;
      }
      if (nxi === tx && nyi === ty && ndir !== endDir) {
        stepCost += 18;
      }

      // Collinear track-sharing penalty keeps EVERY wire in its own distinct parallel lane (O(1) array lookup)
      if ((ndir === 0 ? hUsed[edgeIdx] : vUsed[edgeIdx]) === 1) {
        stepCost += 6500;
      }

      // Perpendicular crossing penalty in O(1)
      const vIdx = nyi * nx + nxi;
      if ((ndir === 0 ? vVertexUsed[vIdx] : hVertexUsed[vIdx]) === 1) {
        stepCost += 150;
      }

      const tentativeG = currG + stepCost;
      if (tentativeG < gScore[nst]!) {
        gScore[nst] = tentativeG;
        cameFrom[nst] = currSt;
        const h = Math.abs(nxPos - goalX) + Math.abs(nyPos - goalY);
        heap.push({ state: nst, f: tentativeG + h });
      }
    };

    while (heap.size > 0) {
      const current = heap.pop()!;
      const st = current.state;
      if (closed[st]) continue;
      closed[st] = 1;

      const dir = (st & 1) as 0 | 1;
      const cell = st >> 1;
      const yi = Math.floor(cell / nx);
      const xi = cell - yi * nx;

      if (xi === tx && yi === ty) {
        goalState = st;
        break;
      }

      const cx = xs[xi]!;
      const cy = ys[yi]!;
      const currG = gScore[st]!;

      // Unrolled 4 orthogonal neighbors (zero array/tuple allocations per A* step)
      if (xi > 0) {
        const eIdx = yi * (nx - 1) + (xi - 1);
        if (hBlocked[eIdx] === 0) tryNeighbor(xi - 1, yi, 0, eIdx, st, dir, currG, cx, cy);
      }
      if (xi < nx - 1) {
        const eIdx = yi * (nx - 1) + xi;
        if (hBlocked[eIdx] === 0) tryNeighbor(xi + 1, yi, 0, eIdx, st, dir, currG, cx, cy);
      }
      if (yi > 0) {
        const eIdx = (yi - 1) * nx + xi;
        if (vBlocked[eIdx] === 0) tryNeighbor(xi, yi - 1, 1, eIdx, st, dir, currG, cx, cy);
      }
      if (yi < ny - 1) {
        const eIdx = yi * nx + xi;
        if (vBlocked[eIdx] === 0) tryNeighbor(xi, yi + 1, 1, eIdx, st, dir, currG, cx, cy);
      }
    }

    // Reconstruct path (with graceful orthogonal fallback if isolated)
    const gridPoints: Point[] = [];
    if (goalState !== -1) {
      let cur = goalState;
      const revGrid: Array<{ xi: number; yi: number }> = [];
      while (cur !== -1) {
        const cell = cur >> 1;
        const yi = Math.floor(cell / nx);
        const xi = cell - yi * nx;
        revGrid.push({ xi, yi });
        cur = cameFrom[cur]!;
      }
      revGrid.reverse();

      // Mark occupied grid edges & vertices in O(1) flat TypedArrays
      for (let i = 0; i < revGrid.length - 1; i++) {
        const a = revGrid[i]!;
        const b = revGrid[i + 1]!;
        if (a.yi === b.yi) {
          const minX = Math.min(a.xi, b.xi);
          hUsed[a.yi * (nx - 1) + minX] = 1;
          hVertexUsed[a.yi * nx + a.xi] = 1;
          hVertexUsed[b.yi * nx + b.xi] = 1;
        } else {
          const minY = Math.min(a.yi, b.yi);
          vUsed[minY * nx + a.xi] = 1;
          vVertexUsed[a.yi * nx + a.xi] = 1;
          vVertexUsed[b.yi * nx + b.xi] = 1;
        }
      }

      for (const g of revGrid) {
        gridPoints.push({ x: xs[g.xi]!, y: ys[g.yi]! });
      }
    } else {
      // Fallback 3-segment orthogonal elbow
      const midX = Math.round((fromStub.stubX + toStub.stubX) / 2);
      gridPoints.push(
        { x: fromStub.stubX, y: fromStub.stubY },
        { x: midX, y: fromStub.stubY },
        { x: midX, y: toStub.stubY },
        { x: toStub.stubX, y: toStub.stubY },
      );
    }

    const startAnchorPts: Point[] =
      fromStub.fanX !== fromStub.pinX || fromStub.fanY !== fromStub.pinY
        ? [
            { x: fromStub.pinX, y: fromStub.pinY },
            { x: fromStub.fanX, y: fromStub.fanY },
            { x: fromStub.stubX, y: fromStub.stubY },
          ]
        : [
            { x: fromStub.pinX, y: fromStub.pinY },
            { x: fromStub.stubX, y: fromStub.stubY },
          ];

    const endAnchorPts: Point[] =
      toStub.fanX !== toStub.pinX || toStub.fanY !== toStub.pinY
        ? [
            { x: toStub.stubX, y: toStub.stubY },
            { x: toStub.fanX, y: toStub.fanY },
            { x: toStub.pinX, y: toStub.pinY },
          ]
        : [
            { x: toStub.stubX, y: toStub.stubY },
            { x: toStub.pinX, y: toStub.pinY },
          ];

    const fullPoints = simplifyOrthogonal([
      ...startAnchorPts,
      ...gridPoints,
      ...endAnchorPts,
    ]);

    // Register simplified segments for crossing checks on subsequent wires
    for (let i = 0; i < fullPoints.length - 1; i++) {
      routedSegments.push({
        x1: fullPoints[i]!.x,
        y1: fullPoints[i]!.y,
        x2: fullPoints[i + 1]!.x,
        y2: fullPoints[i + 1]!.y,
        wireId: wire.id,
        netKeys: wireNets,
      });
    }

    routedByWireId.set(wire.id, {
      wire,
      points: fullPoints,
      pathD: buildRoundedOrthogonalPath(fullPoints),
      labelPoint: findMidpointOnPolyline(fullPoints),
      crossings: [],
      bends: Math.max(0, fullPoints.length - 2),
    });
  }

  // Restore original diagram wire ordering and compute exact perpendicular crossings
  const routedWires = diagram.wires.map((w) => routedByWireId.get(w.id)!);
  for (let i = 0; i < routedWires.length; i++) {
    const wa = routedWires[i]!;
    for (let j = i + 1; j < routedWires.length; j++) {
      const wb = routedWires[j]!;
      if (
        wa.wire.fromRef === wb.wire.fromRef ||
        wa.wire.fromRef === wb.wire.toRef ||
        wa.wire.toRef === wb.wire.fromRef ||
        wa.wire.toRef === wb.wire.toRef
      ) {
        continue;
      }

      for (let sa = 0; sa < wa.points.length - 1; sa++) {
        const a1 = wa.points[sa]!;
        const a2 = wa.points[sa + 1]!;
        for (let sb = 0; sb < wb.points.length - 1; sb++) {
          const b1 = wb.points[sb]!;
          const b2 = wb.points[sb + 1]!;
          const cross = segmentsCrossPerpendicular(a1.x, a1.y, a2.x, a2.y, {
            x1: b1.x,
            y1: b1.y,
            x2: b2.x,
            y2: b2.y,
            wireId: wb.wire.id,
            netKeys: new Set(),
          });
          if (cross) {
            wb.crossings.push(cross);
          }
        }
      }
    }
  }

  // Wires fan directly from the terminal pin contact ring itself, so no artificial mid-air junction dots are drawn
  const junctions: JunctionPoint[] = [];

  return {
    diagram,
    boards: placement.boards,
    pinPositions: placement.pinPositions,
    wires: routedWires,
    junctions,
    issues,
    width: placement.width,
    height: placement.height,
  };
}
