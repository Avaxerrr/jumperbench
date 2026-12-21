import { getPartDefinition, hasPartControl, isPartController } from "./parts/registry.js";
import type { NormalizedBoard, NormalizedDiagram, NormalizedPin, PinSide } from "./schema.js";
import { getBoardConnectors, getBoardSilhouette, resolveBoardSilhouette, type BoardConnector } from "./boardSilhouettes.js";
import { isFramelessComponentKind } from "./components.js";
import { getThreeLeadTerminalOrder, getTwoLeadTerminalOrder } from "./physicalComponents.js";
import { estimatePinLabelWidth, getPinDisplayLabels } from "./pinLabels.js";

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PositionedPin {
  /** A physical jack; its artwork and interaction target share these bounds. */
  connector?: BoardConnector;
  pin: NormalizedPin;
  /** Exact terminal hole coordinate on board edge */
  x: number;
  y: number;
  /** Direction vector pointing outward from the board edge */
  dx: number;
  dy: number;
  /** Outward routing stub point */
  stubX: number;
  stubY: number;
}

export interface PositionedBoard {
  /** Render local artwork once under this transform. Routing uses the outer world geometry. */
  artwork?: { local: PositionedBoard; transform: string };
  board: NormalizedBoard;
  rect: Rect;
  headerHeight: number;
  pins: PositionedPin[];
  terminalLayout?: "three-lead" | "two-lead" | "servo-connector";
  hidePinLabels?: boolean;
}

export interface LayoutMetrics {
  pinPitch: number;
  topBottomPitch: number;
  stubLength: number;
  canvasPadding: number;
}

/** Visible circuit extents in world coordinates, including sockets and routed cables. */
export function getDrawingBounds(
  boards: readonly PositionedBoard[],
  wires: readonly { points: Point[] }[] = [],
): Rect {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  };
  for (const board of boards) {
    include(board.rect.x, board.rect.y);
    include(board.rect.x + board.rect.width, board.rect.y + board.rect.height);
    for (const p of board.pins) {
      const halfW = (p.connector?.width ?? 10) / 2;
      const halfH = (p.connector?.height ?? 10) / 2;
      include(p.x - halfW, p.y - halfH);
      include(p.x + halfW, p.y + halfH);
    }
  }
  for (const wire of wires) for (const p of wire.points) include(p.x, p.y);
  return minX === Infinity ? { x: 0, y: 0, width: 0, height: 0 }
    : { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export const DEFAULT_LAYOUT_METRICS: LayoutMetrics = {
  pinPitch: 28,
  topBottomPitch: 48,
  stubLength: 20,
  canvasPadding: 64,
};

function edgePinLayout(board: NormalizedBoard, pins: NormalizedPin[], metrics: LayoutMetrics) {
  const fixedPitch = getPartDefinition(board)?.pinPitch;
  const frameless = isFramelessComponentKind(board.kind);
  const pitch = fixedPitch ?? (frameless ? 28 : metrics.topBottomPitch);
  const labels = getPinDisplayLabels(board);
  const widths = pins.map(pin => estimatePinLabelWidth(labels.get(pin.id) ?? pin.label, 10.5));
  const offsets = [0];
  for (let i = 1; i < pins.length; i++) offsets.push(offsets[i - 1]! +
    (fixedPitch !== undefined || frameless ? pitch : Math.max(pitch, (widths[i - 1]! + widths[i]!) / 2 + 14)));
  const span = offsets[pins.length - 1] ?? 0;
  const margin = frameless || fixedPitch !== undefined ? 16 : Math.max(16, (widths[0] ?? 0) / 2 + 12, (widths.at(-1) ?? 0) / 2 + 12);
  return { offsets, span, width: pins.length ? span + margin * 2 : 0 };
}

/** Use one pitch calculation for both sizing and physical terminal placement. */
function getTerminalPitch(board: NormalizedBoard): number {
  return getPartDefinition(board)?.terminals?.pitch ??
    Math.max(20, Math.max(0, ...board.pins.map(pin => pin.label.length * 6)) + 12);
}

function measureBoardSize(board: NormalizedBoard, metrics: LayoutMetrics) {
  const defaults = measureDefaultBoardSize(board, metrics);
  const definition = getPartDefinition(board);
  const measured = definition?.measure?.(board);
  const size = { ...defaults, ...measured };
  size.height = Math.max(size.height, definition?.minHeight?.(board) ?? 0);
  const policy = definition?.terminals;
  const order = policy?.order?.(board);
  if (definition?.pinPitch !== undefined && !(order?.length && policy?.layout)) {
    const pitch = definition.pinPitch;
    const maxColumns = Math.max(board.pinsBySide.top.length, board.pinsBySide.bottom.length);
    const maxRows = Math.max(board.pinsBySide.left.length, board.pinsBySide.right.length);
    size.width = Math.max(size.width, (maxColumns - 1) * pitch + 48);
    const pads = isFramelessComponentKind(board.kind) ? 48 : defaults.headerHeight +
      (board.pinsBySide.top.length ? 34 : 16) + (board.pinsBySide.bottom.length ? 34 : 16) + 24;
    size.height = Math.max(size.height, Math.max(0, maxRows - 1) * pitch + pads);
  }
  if (order?.length && policy?.layout) {
    // Preserve the requested pitch, expanding bounds when necessary to fit the
    // terminals with a 24px margin. Custom measurements override default sizes.
    size.width = Math.max(size.width, (order.length - 1) * getTerminalPitch(board) + 48);
    size.height = Math.max(size.height, policy.layout === "servo-connector" ? 68 : 88);
  }
  return size;
}

function measureDefaultBoardSize(board: NormalizedBoard, metrics: LayoutMetrics): {
  width: number;
  height: number;
  headerHeight: number;
} {
  const isRail = board.kind === "rail";
  const isFrameless = isFramelessComponentKind(board.kind);

  if (isFrameless) {
    const leftCount = board.pinsBySide.left.length;
    const rightCount = board.pinsBySide.right.length;
    const topCount = board.pinsBySide.top.length;
    const bottomCount = board.pinsBySide.bottom.length;
    const maxSide = Math.max(leftCount, rightCount, 1);
    const labelLen = Math.max(
      board.name.length,
      (board.value ?? board.voltage?.raw ?? "").length,
    );
    if (getThreeLeadTerminalOrder(board)) {
      const labelWidth = Math.max(...board.pins.map((pin) => pin.label.length * 6));
      const pitch = Math.max(20, labelWidth + 12);
      return { width: Math.max(180, pitch * 2 + 48), height: 156, headerHeight: 0 };
    }
    if (getTwoLeadTerminalOrder(board)) return { width: 164, height: 156, headerHeight: 0 };
    const width = Math.max(
      118,
      Math.min(176, Math.ceil(labelLen * 7.2) + 42),
      Math.max(topCount, bottomCount) * 34 + 36,
    );
    const packageHeight = getPartDefinition(board)?.minHeight?.(board) ?? 70;
    const height = Math.max(packageHeight, 40 + (maxSide - 1) * 26 + 24);
    return { width, height, headerHeight: 0 };
  }

  // Controllers reserve one secondary header row for the live power status/control.
  // Its space is stable when simulation is off, so toggling power never moves pins.
  const hasPowerHeader = isPartController(board) || hasPartControl(board, "usbPower");
  const headerHeight = hasPowerHeader ? 52 : board.subtitle ? (isRail ? 46 : 52) : isRail ? 34 : 38;

  const leftPins = board.pinsBySide.left;
  const rightPins = board.pinsBySide.right;
  const topPins = board.pinsBySide.top;
  const bottomPins = board.pinsBySide.bottom;

  const labels = getPinDisplayLabels(board);
  const labelWidth = (pin: NormalizedPin) => estimatePinLabelWidth(labels.get(pin.id) ?? pin.label) + 22;

  const maxLeftWidth =
    leftPins.length > 0 ? Math.max(...leftPins.map(labelWidth)) : 0;
  const maxRightWidth =
    rightPins.length > 0 ? Math.max(...rightPins.map(labelWidth)) : 0;

  const sideTextWidth =
    leftPins.length > 0 && rightPins.length > 0
      ? maxLeftWidth + maxRightWidth + 28
      : Math.max(maxLeftWidth, maxRightWidth) + 34;

  const topBottomWidth = Math.max(edgePinLayout(board, topPins, metrics).width, edgePinLayout(board, bottomPins, metrics).width);

  const badgeText = board.value ?? board.voltage?.raw;
  const titleWidth =
    Math.ceil(board.name.length * 8.4) +
    (badgeText ? Math.ceil(badgeText.length * 7.2) + 32 : 0) +
    46;
  const subtitleWidth = board.subtitle ? Math.ceil(board.subtitle.length * 6.8) + 32 : 0;

  const minWidth = isRail ? 128 : 176;
  const autoWidth = Math.ceil(
    Math.max(minWidth, sideTextWidth, topBottomWidth, titleWidth, subtitleWidth),
  );

  const silId = resolveBoardSilhouette(board);
  const silDef = getBoardSilhouette(silId);
  const props = silDef?.proportions;
  const effectiveMode = board.sizeMode ?? (props ? "silhouette" : "auto");

  const sideRows = Math.max(leftPins.length, rightPins.length, 1);
  const topPad = topPins.length > 0 ? 34 : 16;
  const bottomPad = bottomPins.length > 0 ? 34 : 16;
  const effectivePitch = getPartDefinition(board)?.pinPitch ??
    (effectiveMode === "silhouette" && props?.pinPitch ? props.pinPitch : metrics.pinPitch);
  const autoBodyHeight = Math.max(
    44,
    topPad + bottomPad + (sideRows - 1) * effectivePitch + 24,
  );
  const autoHeight = Math.ceil(headerHeight + autoBodyHeight);

  if (effectiveMode === "custom") {
    const customW = board.customWidth
      ? Math.max(120, Math.min(800, Math.round(board.customWidth)))
      : props?.width ?? autoWidth;
    const customH = board.customHeight
      ? Math.max(headerHeight + 48, Math.min(1000, Math.round(board.customHeight)))
      : props?.minHeight ?? autoHeight;
    const minCustomHeight = headerHeight + topPad + bottomPad + 24 + (sideRows - 1) * 14;
    return { width: Math.max(customW, sideTextWidth, topBottomWidth), height: Math.max(customH, minCustomHeight), headerHeight };
  }

  if (effectiveMode === "silhouette" && props) {
    // Preserve authentic physical silhouette proportions (e.g. tall ESP32-S3 vs compact boxy XIAO vs wide Uno)
    const width = Math.ceil(Math.max(props.width, sideTextWidth, topBottomWidth));
    const height = Math.ceil(Math.max(props.minHeight, autoHeight));
    return { width, height, headerHeight };
  }

  return { width: autoWidth, height: autoHeight, headerHeight };
}

function selectAnchorBoard(diagram: NormalizedDiagram): NormalizedBoard {
  const mcu = diagram.boards.find(isPartController);
  if (mcu) return mcu;

  const degree = new Map<string, number>();
  for (const w of diagram.wires) {
    degree.set(w.fromBoardId, (degree.get(w.fromBoardId) ?? 0) + 1);
    degree.set(w.toBoardId, (degree.get(w.toBoardId) ?? 0) + 1);
  }

  let best = diagram.boards[0]!;
  let bestDeg = -1;
  for (const b of diagram.boards) {
    const d = degree.get(b.id) ?? 0;
    if (d > bestDeg) {
      bestDeg = d;
      best = b;
    }
  }
  return best;
}

function computeSideAffinity(
  board: NormalizedBoard,
  anchor: NormalizedBoard,
  diagram: NormalizedDiagram,
): { side: PinSide; avgAnchorPinIndex: number; wireCount: number } {
  const counts: Record<PinSide, number> = { left: 0, right: 0, top: 0, bottom: 0 };
  let indexSum = 0;
  let total = 0;

  for (const wire of diagram.wires) {
    let anchorPin: NormalizedPin | null = null;
    if (wire.fromBoardId === anchor.id && wire.toBoardId === board.id) {
      anchorPin = diagram.pinMap.get(wire.fromRef) ?? null;
    } else if (wire.toBoardId === anchor.id && wire.fromBoardId === board.id) {
      anchorPin = diagram.pinMap.get(wire.toRef) ?? null;
    }
    if (anchorPin) {
      counts[anchorPin.side] += 1;
      indexSum += anchorPin.index;
      total += 1;
    }
  }

  // Prefer the side of the anchor with most wires connecting to this board
  let bestSide: PinSide = "right";
  let bestCount = -1;
  for (const side of ["right", "left", "bottom", "top"] as const) {
    if (counts[side] > bestCount) {
      bestCount = counts[side];
      bestSide = side;
    }
  }

  // If this board has no direct wires to anchor, infer from which side its own pins live on
  if (total === 0) {
    if (board.pinsBySide.right.length > 0 && board.pinsBySide.left.length === 0) {
      bestSide = "left";
    } else {
      bestSide = "right";
    }
  }

  return {
    side: bestSide,
    avgAnchorPinIndex: total > 0 ? indexSum / total : 999,
    wireCount: total,
  };
}

function orientSize<T extends { width: number; height: number }>(board: NormalizedBoard, size: T): T {
  return board.rotation === 90 || board.rotation === 270
    ? { ...size, width: size.height, height: size.width } : size;
}

function buildPositionedBoard(
  board: NormalizedBoard, x: number, y: number,
  size: { width: number; height: number; headerHeight: number }, metrics: LayoutMetrics,
): PositionedBoard {
  const angle = board.rotation ?? 0;
  if (!angle) return buildLocalBoard(board, x, y, size, metrics);
  const local = buildLocalBoard(board, 0, 0, orientSize(board, size), metrics);
  const originX = angle === 270 ? x : x + size.width;
  const originY = angle === 90 ? y : y + size.height;
  const rotate = (a: number, b: number) => angle === 90 ? [-b, a] as const
    : angle === 180 ? [-a, -b] as const : [b, -a] as const;
  const pins = local.pins.map(p => {
    const [px, py] = rotate(p.x, p.y);
    const [sx, sy] = rotate(p.stubX, p.stubY);
    const [dx, dy] = rotate(p.dx, p.dy);
    const point = { x: originX + px, y: originY + py };
    return { ...p, ...point, dx, dy, stubX: originX + sx, stubY: originY + sy,
      connector: p.connector && { ...orientSize(board, p.connector), ...point } };
  });
  return { ...local, rect: { x, y, width: size.width, height: size.height }, pins,
    artwork: { local, transform: `translate(${originX} ${originY}) rotate(${angle})` } };
}

function buildLocalBoard(
  board: NormalizedBoard,
  x: number,
  y: number,
  size: { width: number; height: number; headerHeight: number },
  metrics: LayoutMetrics,
): PositionedBoard {
  const rect: Rect = { x, y, width: size.width, height: size.height };
  const pins: PositionedPin[] = [];

  const leftPins = board.pinsBySide.left;
  const rightPins = board.pinsBySide.right;
  const topPins = board.pinsBySide.top;
  const bottomPins = board.pinsBySide.bottom;

  const isFrameless = isFramelessComponentKind(board.kind);
  const topPad = topPins.length > 0 ? 34 : 16;
  const rowPitch = getPartDefinition(board)?.pinPitch ?? (isFrameless ? 26 : board.props?.benchPsu === true ? 54 : metrics.pinPitch);

  const placeSidePins = (sideList: NormalizedPin[], edgeX: number, dx: number) => {
    if (sideList.length === 0) return;
    if (isFrameless) {
      // Vertically center pins neatly on the component symbol body
      const symbolCenterY = y + size.height / 2 - 4;
      const totalSpan = (sideList.length - 1) * rowPitch;
      const startY = symbolCenterY - totalSpan / 2;
      sideList.forEach((pin, idx) => {
        const py = getPartDefinition(board)?.pinPitch === undefined ? Math.round(startY + idx * rowPitch) : startY + idx * rowPitch;
        pins.push({
          pin,
          x: edgeX,
          y: py,
          dx,
          dy: 0,
          stubX: edgeX + dx * metrics.stubLength,
          stubY: py,
        });
      });
    } else {
      // Distribute side pins gracefully inside the available vertical rail zone so custom/tall silhouettes stay balanced
      const railTop = y + size.headerHeight + topPad + 12;
      const railBottom = y + size.height - (bottomPins.length > 0 ? 36 : 24);
      const availSpan = Math.max(0, railBottom - railTop);
      const naturalSpan = (sideList.length - 1) * rowPitch;
      let startY = railTop;
      let actualPitch = rowPitch;

      if (getPartDefinition(board)?.pinPitch !== undefined) {
        startY = railTop + Math.max(0, (availSpan - naturalSpan) / 2);
      } else if (sideList.length > 1) {
        if (naturalSpan > availSpan && availSpan > 0) {
          // Compress pitch neatly to fit inside a custom-sized board without overflowing
          actualPitch = Math.max(14, availSpan / (sideList.length - 1));
        } else if (availSpan - naturalSpan > 36) {
          // On tall official silhouettes with fewer wired pins, center pins cleanly along the header rail
          actualPitch = Math.min(34, Math.max(rowPitch, availSpan / (sideList.length + 1)));
          const usedSpan = (sideList.length - 1) * actualPitch;
          startY = railTop + (availSpan - usedSpan) / 2;
        }
      } else if (availSpan > 40) {
        startY = railTop + availSpan * 0.3;
      }

      sideList.forEach((pin, idx) => {
        const py = getPartDefinition(board)?.pinPitch === undefined ? Math.round(startY + idx * actualPitch) : startY + idx * actualPitch;
        pins.push({
          pin,
          x: edgeX,
          y: py,
          dx,
          dy: 0,
          stubX: edgeX + dx * metrics.stubLength,
          stubY: py,
        });
      });
    }
  };

  placeSidePins(leftPins, x, -1);
  placeSidePins(rightPins, x + size.width, 1);

  if (topPins.length > 0) {
    const edge = edgePinLayout(board, topPins, metrics);
    const startX = x + (size.width - edge.span) / 2;
    topPins.forEach((pin, idx) => {
      const px = getPartDefinition(board)?.pinPitch === undefined ? Math.round(startX + edge.offsets[idx]!) : startX + edge.offsets[idx]!;
      pins.push({
        pin,
        x: px,
        y,
        dx: 0,
        dy: -1,
        stubX: px,
        stubY: y - metrics.stubLength,
      });
    });
  }

  if (bottomPins.length > 0) {
    const edge = edgePinLayout(board, bottomPins, metrics);
    const startX = x + (size.width - edge.span) / 2;
    bottomPins.forEach((pin, idx) => {
      const px = getPartDefinition(board)?.pinPitch === undefined ? Math.round(startX + edge.offsets[idx]!) : startX + edge.offsets[idx]!;
      pins.push({
        pin,
        x: px,
        y: y + size.height,
        dx: 0,
        dy: 1,
        stubX: px,
        stubY: y + size.height + metrics.stubLength,
      });
    });
  }

  const positioned: PositionedBoard = { board, rect, headerHeight: size.headerHeight, pins };
  const policy = getPartDefinition(board)?.terminals;
  const order = policy?.order?.(board);
  const coordinates = policy?.positions?.(board, size);
  if (coordinates) {
    positioned.hidePinLabels = policy?.hideLabels;
    positioned.pins = pins.map(p => {
      const local = coordinates[p.pin.id];
      if (!local || ![local.x, local.y, local.dx, local.dy].every(Number.isFinite)) throw new Error(`Terminal policy for ${board.kind} lacks valid position ${p.pin.id}`);
      return { ...p, x: x + local.x, y: y + local.y, dx: local.dx, dy: local.dy,
        stubX: x + local.x + local.dx * metrics.stubLength, stubY: y + local.y + local.dy * metrics.stubLength };
    });
  }
  if (order && policy?.layout) {
    positioned.terminalLayout = policy.layout;
    const pitch = getTerminalPitch(board);
    const terminalY = policy.layout === "servo-connector" ? y + size.height - 34 : y + size.height / 2 + 34;
    positioned.pins = order.map((id, index) => {
      const pin = pins.find(p => p.pin.id === id);
      if (!pin) throw new Error(`Terminal policy for ${board.kind} references missing pin ${id}`);
      const px = x + size.width / 2 + (index - (order.length - 1) / 2) * pitch;
      return { ...pin, pin: { ...pin.pin, side: "bottom" as const, label: policy.label?.(id) ?? pin.pin.label },
        x: px, y: terminalY, dx: 0, dy: 1, stubX: px, stubY: terminalY + metrics.stubLength };
    });
  }
  for (const connector of getBoardConnectors(positioned)) {
    const pin = positioned.pins.find((p) => p.pin.id === connector.pinId && (p.pin.role === "usb_power" || p.pin.role === "barrel_power" || connector.type === "binding-post"));
    if (!pin) continue;
    pin.connector = connector;
    pin.x = connector.x;
    pin.y = connector.y;
    // Route out of the physical receptacle, including its overhang.
    pin.dx = connector.side === "right" ? 1 : connector.side === "left" ? -1 : 0;
    pin.dy = pin.dx ? 0 : connector.y < y + size.height / 2 ? -1 : 1;
    pin.stubX = pin.x + pin.dx * (connector.width / 2 + metrics.stubLength);
    pin.stubY = pin.y + pin.dy * (connector.height / 2 + metrics.stubLength);
  }
  return positioned;
}

export interface BoardPlacementResult {
  boards: PositionedBoard[];
  pinPositions: Map<string, PositionedPin>;
  width: number;
  height: number;
}

/**
 * Automatically sizes and positions boards into non-overlapping columns/rows
 * with barycenter vertical sorting to minimize wire crossings.
 */
export function layoutBoards(
  diagram: NormalizedDiagram,
  metrics: LayoutMetrics = DEFAULT_LAYOUT_METRICS,
  boardPositionOverrides?: Record<string, Point>,
): BoardPlacementResult {
  if (diagram.boards.length === 0) {
    return {
      boards: [],
      pinPositions: new Map(),
      width: 960,
      height: 580,
    };
  }

  const sizes = new Map<string, { width: number; height: number; headerHeight: number }>();
  for (const board of diagram.boards) {
    sizes.set(board.id, orientSize(board, measureBoardSize(board, metrics)));
  }

  const anchor = selectAnchorBoard(diagram);

  const leftCol: Array<{ board: NormalizedBoard; order: number }> = [];
  const centerCol: Array<{ board: NormalizedBoard; order: number }> = [];
  const rightCol: Array<{ board: NormalizedBoard; order: number }> = [];
  const topRow: Array<{ board: NormalizedBoard; order: number }> = [];
  const bottomRow: Array<{ board: NormalizedBoard; order: number }> = [];

  for (const board of diagram.boards) {
    if (board.id === anchor.id) {
      if (board.position === "left") {
        leftCol.push({ board, order: 0 });
      } else if (board.position === "right") {
        rightCol.push({ board, order: 0 });
      } else {
        centerCol.push({ board, order: 0 });
      }
      continue;
    }

    if (board.position === "left") {
      leftCol.push({ board, order: computeSideAffinity(board, anchor, diagram).avgAnchorPinIndex });
    } else if (board.position === "center") {
      centerCol.push({ board, order: computeSideAffinity(board, anchor, diagram).avgAnchorPinIndex });
    } else if (board.position === "right") {
      rightCol.push({ board, order: computeSideAffinity(board, anchor, diagram).avgAnchorPinIndex });
    } else if (board.position === "top") {
      topRow.push({ board, order: 0 });
    } else if (board.position === "bottom") {
      bottomRow.push({ board, order: 0 });
    } else {
      const affinity = computeSideAffinity(board, anchor, diagram);
      if (affinity.side === "left") {
        leftCol.push({ board, order: affinity.avgAnchorPinIndex });
      } else if (affinity.side === "top") {
        topRow.push({ board, order: affinity.avgAnchorPinIndex });
      } else if (affinity.side === "bottom") {
        bottomRow.push({ board, order: affinity.avgAnchorPinIndex });
      } else {
        rightCol.push({ board, order: affinity.avgAnchorPinIndex });
      }
    }
  }

  leftCol.sort((a, b) => a.order - b.order);
  centerCol.sort((a, b) => a.order - b.order);
  rightCol.sort((a, b) => a.order - b.order);

  // Build active horizontal columns (drop empty ones cleanly)
  const columns = [leftCol, centerCol, rightCol].filter((col) => col.length > 0);

  const wireCount = diagram.wires.length;
  const colGutter = Math.min(240, Math.max(132, 88 + wireCount * 7));
  const rowGap = 54;

  const colWidths = columns.map((col) =>
    Math.max(...col.map((item) => sizes.get(item.board.id)!.width)),
  );
  const colHeights = columns.map((col) =>
    col.reduce((sum, item, idx) => {
      const h = sizes.get(item.board.id)!.height;
      return sum + h + (idx > 0 ? rowGap : 0);
    }, 0),
  );

  const topRowHeight =
    topRow.length > 0
      ? Math.max(...topRow.map((item) => sizes.get(item.board.id)!.height)) + 84
      : 0;

  const maxColHeight = colHeights.length > 0 ? Math.max(...colHeights) : 0;
  const totalMainWidth =
    colWidths.reduce((sum, w) => sum + w, 0) + Math.max(0, columns.length - 1) * colGutter;

  const positioned: PositionedBoard[] = [];
  const pinPositions = new Map<string, PositionedPin>();

  const registerBoard = (pb: PositionedBoard) => {
    positioned.push(pb);
    for (const p of pb.pins) {
      pinPositions.set(p.pin.ref, p);
    }
  };

  // Place top row centered above main columns
  if (topRow.length > 0) {
    const topWidth =
      topRow.reduce((sum, item) => sum + sizes.get(item.board.id)!.width, 0) +
      Math.max(0, topRow.length - 1) * 64;
    let curX = metrics.canvasPadding + Math.max(0, (totalMainWidth - topWidth) / 2);
    for (const item of topRow) {
      const sz = sizes.get(item.board.id)!;
      registerBoard(buildPositionedBoard(item.board, curX, metrics.canvasPadding, sz, metrics));
      curX += sz.width + 64;
    }
  }

  // Place main columns vertically centered relative to the tallest column
  let curColX = metrics.canvasPadding;
  columns.forEach((col, colIdx) => {
    const colW = colWidths[colIdx]!;
    const colH = colHeights[colIdx]!;
    let curY = metrics.canvasPadding + topRowHeight + Math.floor((maxColHeight - colH) / 2);

    for (const item of col) {
      const sz = sizes.get(item.board.id)!;
      const offsetX = curColX + Math.floor((colW - sz.width) / 2);
      registerBoard(buildPositionedBoard(item.board, offsetX, curY, sz, metrics));
      curY += sz.height + rowGap;
    }

    curColX += colW + colGutter;
  });

  // Place bottom row centered beneath main columns
  if (bottomRow.length > 0) {
    const bottomWidth =
      bottomRow.reduce((sum, item) => sum + sizes.get(item.board.id)!.width, 0) +
      Math.max(0, bottomRow.length - 1) * 64;
    let curX = metrics.canvasPadding + Math.max(0, (totalMainWidth - bottomWidth) / 2);
    const bottomY = metrics.canvasPadding + topRowHeight + maxColHeight + 84;
    for (const item of bottomRow) {
      const sz = sizes.get(item.board.id)!;
      registerBoard(buildPositionedBoard(item.board, curX, bottomY, sz, metrics));
      curX += sz.width + 64;
    }
  }

  // Apply any user drag position overrides cleanly while preserving exact pin coordinates
  if (boardPositionOverrides && Object.keys(boardPositionOverrides).length > 0) {
    const overridden: PositionedBoard[] = [];
    pinPositions.clear();
    for (const pb of positioned) {
      const ov = boardPositionOverrides[pb.board.id];
      const sz = sizes.get(pb.board.id)!;
      const nextPb = ov
        ? buildPositionedBoard(
            pb.board,
            Math.round(ov.x),
            Math.round(ov.y),
            sz,
            metrics,
          )
        : pb;
      overridden.push(nextPb);
      for (const p of nextPb.pins) {
        pinPositions.set(p.pin.ref, p);
      }
    }
    positioned.length = 0;
    positioned.push(...overridden);
  }

  let maxX = 0;
  let maxY = 0;
  for (const pb of positioned) {
    maxX = Math.max(maxX, pb.rect.x + pb.rect.width);
    maxY = Math.max(maxY, pb.rect.y + pb.rect.height);
  }

  return {
    boards: positioned,
    pinPositions,
    width: Math.ceil(Math.max(640, maxX + metrics.canvasPadding)),
    height: Math.ceil(Math.max(420, maxY + metrics.canvasPadding)),
  };
}
