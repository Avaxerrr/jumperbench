import { getBoardDatabaseEntry } from "./boardDatabase.js";
import { canSwapComponentPolarity } from "./componentSettings.js";
import { getAllComponentTemplates, getPartDefinition } from "./parts/registry.js";
import type { ComponentTemplate } from "./parts/types.js";
import { normalizeWiringSpec, type BoardSpec, type NormalizedBoard, type NormalizedDiagram, type PinInput, type WiringSpecInput } from "./schema.js";

const sides = ["left", "right", "top", "bottom"] as const;
const idOf = (pin: PinInput) => typeof pin === "string" ? pin : pin.id;
type Pins = NonNullable<BoardSpec["pins"]>;
type Difference = "terminal positions" | "terminal IDs" | "artwork" | "family";

function compare(board: NormalizedBoard, catalog: ComponentTemplate[]) {
  const preset = board.catalogId ? catalog.find(item => item.templateId === board.catalogId)?.spec : undefined;
  const stock = getBoardDatabaseEntry(board.template)?.spec ?? preset;
  const family = getPartDefinition(board);
  if (!stock && !(family?.terminals?.fixed || family?.frameless)) return;
  // Expanded older saves can have a different pin count or silhouette than the
  // family default. Accept only a complete match to a registered variant.
  if (!stock && catalog.some(({ spec }) => {
    if (spec.kind !== board.kind || spec.template || (spec.visual ?? "auto") !== board.visual) return false;
    const variant = spec.pins ?? family?.defaultPins;
    return variant && sides.every(side => {
      const pins = variant[side] ?? [];
      return pins.length === board.pinsBySide[side].length &&
        pins.every((p, i) => idOf(p) === board.pinsBySide[side][i]?.id);
    });
  })) return;
  const pins = stock?.pins ?? family?.defaultPins;
  if (!pins) return;
  const slots = sides.flatMap(side => (pins[side] ?? []).map(pin => ({ side, id: idOf(pin) })));
  const ids = new Set(board.pins.map(p => p.id));
  const sameIds = ids.size === slots.length && slots.every(slot => ids.has(slot.id));
  // Configurable families such as power supplies can describe distinct models
  // with different terminal sets. Only compare an identifiable package.
  if (!stock && !sameIds && !family?.frameless) return;
  const differences: Difference[] = [];
  if (stock?.kind && board.kind !== stock.kind) differences.push("family");
  if (!sameIds) differences.push("terminal IDs");
  else {
    const fits = (swap: boolean) => slots.every(({ side, id }, i) =>
      board.pins[i]?.side === side && board.pins[swap ? 1 - i : i]?.id === id);
    if (!fits(false) && !(canSwapComponentPolarity(board) && fits(true))) {
      differences.push("terminal positions");
    }
  }
  // Canvas dimensions are layout preferences. Only a different silhouette
  // changes the selected stock artwork.
  if (board.visual !== (stock?.visual ?? "auto")) differences.push("artwork");
  if (!differences.length) return;
  return { pins, differences, canRestore: sameIds && !differences.includes("family") };
}

const nameKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9.]/g, "");

/** Detect handmade lookalikes conservatively. A name match never replaces a part. */
function suggestedPreset(board: NormalizedBoard, catalog: ComponentTemplate[]) {
  if (board.template || board.catalogId || !board.pins.length) return;
  const key = nameKey(board.name);
  if (key.length < 5) return;
  const matches = catalog.filter(item => {
    if (board.value && item.spec.value && nameKey(board.value) !== nameKey(item.spec.value)) return false;
    return [item.label, item.spec.name, item.templateId].some(label => label && nameKey(label) === key);
  });
  if (matches.length === 1 && (matches[0]!.spec.template || matches[0]!.spec.kind !== board.kind))
    return matches[0]!.templateId;
}

export function inspectStockGeometry(board: NormalizedBoard, catalog = getAllComponentTemplates()) {
  const mismatch = compare(board, catalog);
  if (mismatch) return { id: board.id, differences: mismatch.differences, canRestore: mismatch.canRestore };
  const suggestedCatalogId = suggestedPreset(board, catalog);
  if (suggestedCatalogId) return { id: board.id, suggestedCatalogId };
}

export function stockAdvice(diagram: NormalizedDiagram, boardIds?: string[]) {
  const catalog = getAllComponentTemplates();
  const selected = boardIds && new Set(boardIds);
  const stock = diagram.boards
    .filter(board => !selected || selected.has(board.id))
    .map(board => inspectStockGeometry(board, catalog)).filter(Boolean);
  return stock.length ? { stock } : {};
}

function geometryKey(board: NormalizedBoard) {
  return JSON.stringify([board.kind, board.template, board.catalogId, board.visual,
    board.pins.map(pin => [pin.side, pin.id])]);
}

/** Guard new model-authored overrides. Never block loading a legacy drawing or
 * editing a value, position, rotation or wire on a customized component. */
export function checkStockChanges(previous: WiringSpecInput | undefined, next: NormalizedDiagram, allowCustomGeometry = false) {
  if (allowCustomGeometry) return;
  const catalog = getAllComponentTemplates();
  let before: NormalizedDiagram["boardMap"] | undefined;
  for (const board of next.boards) {
    const mismatch = compare(board, catalog);
    if (!mismatch) continue;
    if (previous && !before) before = normalizeWiringSpec(previous).boardMap;
    const old = before?.get(board.id);
    if (old && geometryKey(old) === geometryKey(board)) continue;
    throw Error(`${board.id} overrides stock ${mismatch.differences.join(" and ")}. Omit pins and artwork overrides, use rotation for orientation, or set allowCustomGeometry: true for intentional customization.`);
  }
}

/** Change slots, never pin identities or wire references. Preserve labels,
 * aliases, assignments and instance-specific electrical attributes. */
export function restoreStockGeometry(spec: WiringSpecInput, ids: string[]): WiringSpecInput {
  const before = normalizeWiringSpec(spec);
  const catalog = getAllComponentTemplates();
  const next = structuredClone(spec);
  for (const id of new Set(ids)) {
    const target = next.boards.find(b => b.id === id);
    const board = before.boardMap.get(id);
    if (!target || !board) throw Error(`Unknown component: ${id}`);
    const mismatch = compare(board, catalog);
    if (!mismatch) throw Error(`No stock geometry differences to restore on ${id}.`);
    if (!mismatch.canRestore) throw Error(`Cannot restore ${id} without changing its family or terminal IDs.`);
    if (mismatch.differences.includes("terminal positions") && target.pins) {
      const byId = new Map(sides.flatMap(side => target.pins?.[side] ?? []).map(pin => [idOf(pin), pin]));
      const pins: Pins = {};
      for (const side of sides) {
        const slots = mismatch.pins[side];
        if (slots?.length) pins[side] = slots.map(pin => byId.get(idOf(pin))!);
      }
      target.pins = pins;
    }
    if (mismatch.differences.includes("artwork")) delete target.visual;
  }
  const after = normalizeWiringSpec(next);
  if (after.wires.some((wire, i) => wire.fromRef !== before.wires[i]?.fromRef || wire.toRef !== before.wires[i]?.toRef))
    throw Error("Restoring stock geometry would change wire endpoints. Use exact pin IDs.");
  return next;
}
