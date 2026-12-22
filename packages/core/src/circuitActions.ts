import { getPartDefinition } from "./parts/registry.js";
import { catalogFamilyOf } from "./parts/catalogFamilies.js";
import type {
  BoardKind,
  BoardSizeMode,
  BoardSpec,
  BoardVisual,
  NormalizedWire,
  PinInput,
  PinRole,
  PinSide,
  WireSpec,
  WiringSpecInput,
} from "./schema.js";
import { getAllComponentTemplates, getDefaultPinsForKind } from "./components.js";
import { formatValueFromProps, getComponentPropertyPatch, inferLedForwardVoltage, resolveComponentProps } from "./componentSpecs.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";
import { inferPinRole, isUartRole, normalizeWiringSpec, resolvePinRef } from "./schema.js";
import { canFlipBoardPins, canSwapComponentPolarity } from "./componentSettings.js";

function cloneSpec(spec: WiringSpecInput): WiringSpecInput {
  return JSON.parse(JSON.stringify(spec)) as WiringSpecInput;
}

function toPinObject(pin: PinInput): Exclude<PinInput, string> {
  if (typeof pin === "string") {
    return { id: pin, label: pin };
  }
  return { ...pin };
}

function slugId(raw: string, fallback: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 20);
  return clean || fallback;
}

export function generateUniqueBoardId(spec: WiringSpecInput, baseName: string): string {
  const existing = new Set(spec.boards.map((b) => b.id));
  const base = slugId(baseName, "part");
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

export function generateUniquePinId(board: BoardSpec, baseLabel: string): string {
  const existing = new Set<string>();
  const sides: PinSide[] = ["left", "right", "top", "bottom"];
  const pins =
    board.pins ??
    getBoardDatabaseEntry(board.template)?.spec.pins ??
    getDefaultPinsForKind(board.kind ?? "module") ??
    {};
  for (const side of sides) {
    for (const p of pins[side] ?? []) {
      existing.add(typeof p === "string" ? p : p.id);
    }
  }
  const base =
    baseLabel
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "PIN";
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

export function updateBenchMeta(
  spec: WiringSpecInput,
  patch: { title?: string; description?: string },
): WiringSpecInput {
  const next = cloneSpec(spec);
  if (patch.title !== undefined && patch.title.trim()) {
    next.title = patch.title.trim();
  }
  if (patch.description !== undefined) {
    next.description = patch.description.trim() || undefined;
  }
  return next;
}

export function addBoardToSpec(
  spec: WiringSpecInput,
  board: Omit<BoardSpec, "id"> & { id?: string },
): { spec: WiringSpecInput; boardId: string } {
  const next = cloneSpec(spec);
  const existing = new Set(next.boards.map((b) => b.id));
  const boardId =
    board.id && !existing.has(board.id)
      ? board.id
      : generateUniqueBoardId(next, board.name ?? board.kind ?? "part");
  next.boards.push({ ...board, id: boardId });
  return { spec: next, boardId };
}

/** Swaps left and right pin arrays on a board/part while keeping all attached wires intact. */
export function flipBoardPinsInSpec(
  spec: WiringSpecInput,
  boardId: string,
): WiringSpecInput {
  const target = spec.boards.find((board) => board.id === boardId);
  if (!target) return spec;
  const normalized = normalizeWiringSpec({ title: spec.title, boards: [target], wires: [] }).boards[0];
  if (!normalized || !canFlipBoardPins(normalized)) return spec;
  const next = cloneSpec(spec);
  const board = next.boards.find((b) => b.id === boardId);
  if (!board) return spec;
  const defaultPins =
    getBoardDatabaseEntry(board.template)?.spec.pins ??
    getDefaultPinsForKind(board.kind ?? "module");
  const pins = board.pins ?? (defaultPins ? JSON.parse(JSON.stringify(defaultPins)) : {});
  const oldLeft = pins.left;
  const oldRight = pins.right;
  pins.left = oldRight;
  pins.right = oldLeft;
  board.pins = pins;
  return next;
}

/** Exchange the two terminal slots, including terminals sharing a top/bottom/side row. */
export function swapComponentPolarityInSpec(spec: WiringSpecInput, boardId: string): WiringSpecInput {
  const target = spec.boards.find((board) => board.id === boardId);
  if (!target) return spec;
  const normalized = normalizeWiringSpec({ title: spec.title, boards: [target], wires: [] }).boards[0];
  if (!normalized || !canSwapComponentPolarity(normalized)) return spec;
  const next = cloneSpec(spec);
  const board = next.boards.find((item) => item.id === boardId)!;
  const pins = ensureBoardPins(board);
  const slots = (["left", "right", "top", "bottom"] as const).flatMap((side) =>
    (pins[side] ?? []).map((pin, index) => ({ side, index, pin })));
  const [a, b] = slots;
  if (!a || !b) return spec;
  pins[a.side]![a.index] = b.pin;
  pins[b.side]![b.index] = a.pin;
  return next;
}

/** Resolve IDs and aliases before removing anything that could change them. */
function filterWires(spec: WiringSpecInput, keep: (wire: NormalizedWire, index: number) => boolean): WiringSpecInput {
  const next = cloneSpec(spec);
  if (!next.wires?.length) return next;
  const { wires } = normalizeWiringSpec(spec);
  let shifted = false;
  next.wires = next.wires.filter((raw, index) => {
    const wire = wires[index]!;
    if (!keep(wire, index)) {
      shifted = true;
      return false;
    }
    // A later edit in the same transaction must still target the original ID.
    if (shifted && raw.id !== wire.id) raw.id = wire.id;
    return true;
  });
  return next;
}

export function removeBoardFromSpec(
  spec: WiringSpecInput,
  boardId: string,
): WiringSpecInput {
  return removeBoardsFromSpec(spec, [boardId]);
}

export function removeBoardsFromSpec(
  spec: WiringSpecInput,
  boardIds: readonly string[],
): WiringSpecInput {
  const toRemove = new Set(boardIds);
  if (toRemove.size === 0) return spec;
  const next = filterWires(spec, w => !toRemove.has(w.fromBoardId) && !toRemove.has(w.toBoardId));
  next.boards = next.boards.filter((b) => !toRemove.has(b.id));
  if (next.canvasGroups) next.canvasGroups = next.canvasGroups
    .map(group => ({ ...group, boardIds: group.boardIds.filter(id => !toRemove.has(id)) }))
    .filter(group => group.boardIds.length > 0);
  return next;
}

export function updateBoardInSpec(
  spec: WiringSpecInput,
  boardId: string,
  patch: {
    iconId?: string | null;
    name?: string;
    subtitle?: string;
    kind?: BoardKind;
    visual?: BoardVisual;
    sizeMode?: BoardSizeMode;
    width?: number;
    height?: number;
    voltage?: string;
    value?: string;
    props?: Record<string, string | number | boolean>;
    powerProfile?: BoardSpec["powerProfile"];
    uartRoles?: BoardSpec["uartRoles"];
    behaviorProgram?: BoardSpec["behaviorProgram"] | null;
    polarized?: boolean;
    color?: string;
  },
): WiringSpecInput {
  const next = cloneSpec(spec);
  const target = next.boards.find((b) => b.id === boardId);
  if (!target) return spec;

  // Compact boards often specify only a catalogId. Use the same effective kind as the renderer.
  const effective = normalizeWiringSpec({ title: next.title, boards: [{ ...target, kind: patch.kind ?? target.kind }], wires: [] }).boards[0]!;
  const kind = patch.kind ?? effective.kind;
  const definition = getPartDefinition({ kind, template: target.template });
  if (patch.value && patch.value !== effective.value && target.props && target.catalogId &&
      catalogFamilyOf(target.catalogId)?.keys && !target.template) {
    // A shorthand value edit must not leave the previous preset's explicit properties
    // shadowing the new resistance, capacitance or LED color in the simulator.
    const fromValue = definition?.hydrateProps?.({ ...effective, props: undefined, value: patch.value });
    if (fromValue && Object.keys(fromValue).some(key => Object.hasOwn(target.props!, key)))
      patch = { ...patch, props: { ...fromValue, ...patch.props } };
  }
  if (definition?.controls?.ledColor && typeof patch.props?.color === "string" && patch.props.color !== resolveComponentProps(effective).color) {
    patch = { ...patch, value: patch.value ?? patch.props.color, props: {
      forwardVoltageV: inferLedForwardVoltage(patch.props.color), ...patch.props,
    } };
  }
  if (patch.props && Object.keys(patch.props).length > 0) {
    patch = { ...getComponentPropertyPatch({ kind, template: target.template }, { ...resolveComponentProps(effective), ...patch.props }), ...patch };
  }

  if (patch.name !== undefined && patch.name.trim()) target.name = patch.name.trim();
  if (patch.uartRoles !== undefined) {
    if (Object.keys(patch.uartRoles).length) target.uartRoles = { ...patch.uartRoles };
    else delete target.uartRoles;
  }
  if (patch.iconId !== undefined) target.iconId = patch.iconId ?? undefined;
  if (Object.prototype.hasOwnProperty.call(patch, "powerProfile")) {
    if (patch.powerProfile === undefined) delete target.powerProfile;
    else target.powerProfile = structuredClone(patch.powerProfile);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "behaviorProgram")) {
    if (patch.behaviorProgram == null) delete target.behaviorProgram;
    else target.behaviorProgram = structuredClone(patch.behaviorProgram);
  }
  if (patch.subtitle !== undefined) target.subtitle = patch.subtitle.trim() || undefined;
  if (patch.kind !== undefined) target.kind = patch.kind;
  if (patch.visual !== undefined) target.visual = patch.visual;
  if (patch.sizeMode !== undefined) target.sizeMode = patch.sizeMode;
  if (patch.width !== undefined) {
    target.width = Number.isFinite(patch.width) && patch.width >= 100 ? Math.round(patch.width) : undefined;
  }
  if (patch.height !== undefined) {
    target.height = Number.isFinite(patch.height) && patch.height >= 80 ? Math.round(patch.height) : undefined;
  }
  if (patch.voltage !== undefined) {
    target.voltage = patch.voltage.trim() || undefined;
    // The family declares which output terminals follow its voltage setting.
    if (definition?.voltagePins) {
      const pins = ensureBoardPins(target);
      const outputs = new Set(definition.voltagePins(target).map(id => id.toUpperCase()));
      for (const side of ["left", "right", "top", "bottom"] as const) {
        pins[side] = pins[side]?.map(raw => {
          const pin = toPinObject(raw);
          return outputs.has(pin.id.toUpperCase()) ? { ...pin, voltage: target.voltage } : raw;
        });
      }
    }
  }

  if (patch.value !== undefined) target.value = patch.value.trim() || undefined;
  if (patch.props !== undefined) {
    if (Object.keys(patch.props).length > 0) {
      target.props = { ...(target.props ?? {}), ...patch.props };
      // Auto-sync compact `value` summary when props change and caller didn't pass an explicit value
      if (patch.value === undefined) {
        const synced = formatValueFromProps({ kind, template: target.template }, resolveComponentProps({ ...effective, props: { ...effective.props, ...target.props } }), target.value ?? effective.value ?? "");
        if (synced) target.value = synced;
      }
    } else {
      target.props = undefined;
    }
  }
  if (patch.polarized !== undefined) target.polarized = patch.polarized;
  if (patch.color !== undefined) target.color = patch.color.trim() || undefined;
  return next;
}

function ensureBoardPins(board: BoardSpec): NonNullable<BoardSpec["pins"]> {
  if (!board.pins) {
    const preset = board.catalogId && !board.template
      ? getAllComponentTemplates().find(item => item.templateId === board.catalogId)?.spec
      : undefined;
    const def = getBoardDatabaseEntry(board.template ?? preset?.template)?.spec.pins ??
      preset?.pins ?? getDefaultPinsForKind(board.kind ?? preset?.kind ?? "module");
    board.pins = def ? (JSON.parse(JSON.stringify(def)) as NonNullable<BoardSpec["pins"]>) : {};
  }
  return board.pins;
}

export function addPinToBoardInSpec(
  spec: WiringSpecInput,
  boardId: string,
  side: PinSide,
  pin: {
    id?: string;
    label: string;
    role?: PinRole;
    voltage?: string;
    row?: string;
    unused?: boolean;
    note?: string;
  },
): WiringSpecInput {
  const next = cloneSpec(spec);
  const board = next.boards.find((b) => b.id === boardId);
  if (!board) return spec;
  const pins = ensureBoardPins(board);

  const pinId = pin.id?.trim() || generateUniquePinId(board, pin.label);
  const arr = pins[side] ?? [];
  arr.push({
    id: pinId,
    label: pin.label.trim() || pinId,
    role: pin.role,
    voltage: pin.voltage?.trim() || undefined,
    row: pin.row?.trim() || undefined,
    unused: pin.unused || undefined,
    note: pin.note?.trim() || undefined,
  });
  pins[side] = arr;
  return next;
}

function clearUartRole(board: BoardSpec, pinId: string): void {
  if (!board.uartRoles) return;
  delete board.uartRoles[pinId];
  if (!Object.keys(board.uartRoles).length) delete board.uartRoles;
}

export function updatePinInSpec(
  spec: WiringSpecInput,
  boardId: string,
  pinId: string,
  patch: {
    label?: string;
    role?: PinRole;
    voltage?: string;
    row?: string;
    unused?: boolean;
    note?: string;
    side?: PinSide;
  },
): WiringSpecInput {
  const next = cloneSpec(spec);
  const board = next.boards.find((b) => b.id === boardId);
  if (!board) return spec;
  const inherited = !board.pins;
  const pins = ensureBoardPins(board);

  const sides: PinSide[] = ["left", "right", "top", "bottom"];
  for (const side of sides) {
    const list = pins[side];
    if (!list) continue;
    const idx = list.findIndex((p) => (typeof p === "string" ? p === pinId : p.id === pinId));
    if (idx < 0) continue;

    const updated = toPinObject(list[idx]!);
    const baseRole = updated.role ?? inferPinRole(updated.label ?? updated.id, updated.aliases);
    if (patch.role !== undefined) {
      if (baseRole === "gpio" && isUartRole(patch.role)) {
        board.uartRoles = { ...board.uartRoles, [pinId]: patch.role };
      } else {
        clearUartRole(board, pinId);
        updated.role = patch.role;
      }
    }
    // A direction-only edit keeps the manufacturer's pin list inherited.
    if (inherited && baseRole === "gpio" && patch.role && (isUartRole(patch.role) || patch.role === "gpio") &&
        (patch.label === undefined || patch.label === (updated.label ?? updated.id)) &&
        (patch.voltage === undefined || patch.voltage === (updated.voltage ?? "")) &&
        (patch.note === undefined || patch.note === (updated.note ?? "")) &&
        (patch.row === undefined || patch.row === (updated.row ?? "")) &&
        (patch.unused === undefined || patch.unused === Boolean(updated.unused)) &&
        (patch.side === undefined || patch.side === side)) {
      delete board.pins;
      return next;
    }
    if (board.uartRoles && Object.hasOwn(board.uartRoles, pinId)) updated.role = "gpio";
    if (patch.label !== undefined && patch.label.trim()) updated.label = patch.label.trim();
    if (patch.voltage !== undefined) updated.voltage = patch.voltage.trim() || undefined;
    if (patch.row !== undefined) updated.row = patch.row.trim() || undefined;
    if (patch.unused !== undefined) updated.unused = patch.unused || undefined;
    if (patch.note !== undefined) updated.note = patch.note.trim() || undefined;

    if (patch.side && patch.side !== side) {
      list.splice(idx, 1);
      const dest = pins[patch.side] ?? [];
      dest.push(updated);
      pins[patch.side] = dest;
    } else {
      list[idx] = updated;
    }
    return next;
  }

  return spec;
}

/**
 * Moves a pin to a target board edge (`left` | `right` | `top` | `bottom`) and/or
 * reorders its slot index within that edge while keeping all connected wires intact.
 */
export function reorderPinInSpec(
  spec: WiringSpecInput,
  boardId: string,
  pinId: string,
  targetSide: PinSide,
  targetIndex?: number,
): WiringSpecInput {
  const next = cloneSpec(spec);
  const board = next.boards.find((b) => b.id === boardId);
  if (!board) return spec;
  const pins = ensureBoardPins(board);

  const sides: PinSide[] = ["left", "right", "top", "bottom"];
  let foundSide: PinSide | null = null;
  let foundIdx = -1;
  let pinItem: PinInput | null = null;

  for (const side of sides) {
    const list = pins[side];
    if (!list) continue;
    const idx = list.findIndex((p) => (typeof p === "string" ? p === pinId : p.id === pinId));
    if (idx >= 0) {
      foundSide = side;
      foundIdx = idx;
      pinItem = list[idx]!;
      break;
    }
  }

  if (!foundSide || !pinItem) return spec;

  // Remove from source side
  const srcList = pins[foundSide]!;
  srcList.splice(foundIdx, 1);
  if (srcList.length === 0) {
    delete pins[foundSide];
  }

  // Insert into destination side at requested index
  const destList = pins[targetSide] ?? [];
  let insertAt = targetIndex ?? destList.length;
  // When moving down within the same edge, adjust index for the removed slot
  if (foundSide === targetSide && targetIndex !== undefined && foundIdx < targetIndex) {
    insertAt = Math.max(0, insertAt - 1);
  }
  insertAt = Math.max(0, Math.min(destList.length, insertAt));
  destList.splice(insertAt, 0, pinItem);
  pins[targetSide] = destList;

  return next;
}

export function removePinFromSpec(
  spec: WiringSpecInput,
  boardId: string,
  pinId: string,
): WiringSpecInput {
  const targetRef = `${boardId}.${pinId}`;
  const next = filterWires(spec, w => w.fromRef !== targetRef && w.toRef !== targetRef);
  const board = next.boards.find((b) => b.id === boardId);
  if (!board) return spec;
  const pins = ensureBoardPins(board);

  const sides: PinSide[] = ["left", "right", "top", "bottom"];
  for (const side of sides) {
    const list = pins[side];
    if (!list) continue;
    pins[side] = list.filter((p) => (typeof p === "string" ? p !== pinId : p.id !== pinId));
  }

  clearUartRole(board, pinId);
  return next;
}

export function addWireToSpec(
  spec: WiringSpecInput,
  wire: WireSpec,
): { spec: WiringSpecInput; added: boolean; wireId?: string } {
  const result = addWiresToSpec(spec, [wire]);
  const wireId = result.addedIds[0];
  return wireId ? { spec: result.spec, added: true, wireId } : { spec, added: false };
}

/** Compare canonical endpoints while preserving the user's original pin spelling. */
export function addWiresToSpec(spec: WiringSpecInput, additions: readonly WireSpec[]) {
  const diagram = normalizeWiringSpec(spec);
  const pair = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a]);
  const connected = new Set(diagram.wires.map(w => pair(w.fromRef, w.toRef)));
  const usedIds = new Set(diagram.wires.map(w => w.id));
  const addedIds: string[] = [];
  const next = cloneSpec(spec);
  const wires = next.wires ?? [];
  for (const wire of additions) {
    const from = resolvePinRef(diagram, wire.from)?.ref ?? wire.from;
    const to = resolvePinRef(diagram, wire.to)?.ref ?? wire.to;
    const key = pair(from, to);
    if (from === to || connected.has(key)) continue;

    let n = wires.length + 1;
    let id = wire.id ?? `w${n}`;
    while (usedIds.has(id)) id = `w${++n}`;
    connected.add(key);
    usedIds.add(id);
    addedIds.push(id);
    wires.push({ ...wire, id });
  }
  next.wires = wires;
  return { spec: addedIds.length ? next : spec, addedIds };
}

export function removeWireFromSpec(
  spec: WiringSpecInput,
  wireIndexOrId: string | number,
): WiringSpecInput {
  return typeof wireIndexOrId === "number"
    ? filterWires(spec, (_, index) => index !== wireIndexOrId)
    : removeWiresFromSpec(spec, [wireIndexOrId]);
}

/** Removes multiple wires by ID in a single atomic spec update. */
export function removeWiresFromSpec(
  spec: WiringSpecInput,
  wireIds: readonly string[],
): WiringSpecInput {
  const drop = new Set(wireIds);
  return drop.size ? filterWires(spec, wire => !drop.has(wire.id)) : spec;
}

function orient2d(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  if (
    Math.max(ax, bx) < Math.min(cx, dx) ||
    Math.max(cx, dx) < Math.min(ax, bx) ||
    Math.max(ay, by) < Math.min(cy, dy) ||
    Math.max(cy, dy) < Math.min(ay, by)
  ) {
    return false;
  }
  const o1 = orient2d(ax, ay, bx, by, cx, cy);
  const o2 = orient2d(ax, ay, bx, by, dx, dy);
  const o3 = orient2d(cx, cy, dx, dy, ax, ay);
  const o4 = orient2d(cx, cy, dx, dy, bx, by);
  if ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) {
    if ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0)) return true;
  }
  // Collinear / endpoint touch tolerance
  return o1 === 0 || o2 === 0 || o3 === 0 || o4 === 0;
}

/**
 * Returns IDs of all routed wires whose polyline intersects a user's knife-cut swipe trail.
 */
export function findWiresCrossedByPolyline(
  wires: ReadonlyArray<{ wire: { id: string }; points: ReadonlyArray<{ x: number; y: number }> }>,
  trail: ReadonlyArray<{ x: number; y: number }>,
): string[] {
  if (trail.length < 2) return [];
  const hitIds: string[] = [];
  for (const rw of wires) {
    const pts = rw.points;
    if (pts.length < 2) continue;
    let hit = false;
    for (let i = 0; i < trail.length - 1 && !hit; i++) {
      const a = trail[i]!;
      const b = trail[i + 1]!;
      for (let j = 0; j < pts.length - 1; j++) {
        const c = pts[j]!;
        const d = pts[j + 1]!;
        if (segmentsIntersect(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)) {
          hit = true;
          break;
        }
      }
    }
    if (hit) hitIds.push(rw.wire.id);
  }
  return hitIds;
}

export function updateWireInSpec(
  spec: WiringSpecInput,
  wireId: string,
  patch: { note?: string; label?: string; color?: string; groups?: string[]; electrical?: WireSpec["electrical"] | null },
): WiringSpecInput {
  const next = cloneSpec(spec);
  const wires = next.wires ?? [];
  const index = normalizeWiringSpec(spec).wires.findIndex(wire => wire.id === wireId);
  const target = wires[index];
  if (!target) return spec;

  if (patch.note !== undefined) target.note = patch.note.trim() || undefined;
  if (patch.label !== undefined) target.label = patch.label.trim() || undefined;
  if (patch.color !== undefined) target.color = patch.color.trim() || undefined;
  if (patch.groups !== undefined) target.groups = patch.groups;
  if (patch.electrical === null) delete target.electrical;
  else if (patch.electrical !== undefined) target.electrical = structuredClone(patch.electrical);
  return next;
}
