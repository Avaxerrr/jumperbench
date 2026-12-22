import type { ComponentTemplate } from "./types.js";
import { normalizeWiringSpec, type BoardSpec, type WiringSpecInput } from "../schema.js";
import { inspectStockGeometry } from "../stockGeometry.js";
import { swapComponentPolarityInSpec } from "../circuitActions.js";
import { getAllComponentTemplates } from "./registry.js";
import { catalogFamilyOf } from "./catalogFamilies.js";
import { LED_COLOR_PRESETS } from "./artworkUtils.js";
import { getComponentGuide, inferLedForwardVoltage, formatValueFromProps, resolveComponentProps, type ComponentPropsMap } from "./properties.js";

export { getCatalogVariantLabel, getCatalogVariantDetails } from "./catalogFamilies.js";

export interface CatalogCard {
  id: string;
  label: string;
  family?: string;
  template: ComponentTemplate;
  variants: ComponentTemplate[];
}

/** Group only the visible matches, but offer the other presets when changing a selection. */
export function groupCatalogTemplates(items: readonly ComponentTemplate[]): CatalogCard[] {
  const templates = new Map(getAllComponentTemplates().map(t => [t.templateId, t]));
  const matches = new Map(items.map(t => [t.templateId, t]));
  const cards: CatalogCard[] = [];
  const seen = new Set<string>();
  for (const t of items) {
    const family = catalogFamilyOf(t.templateId);
    if (!family) {
      cards.push({ id: t.templateId, label: t.label, template: t, variants: [t] });
      continue;
    }
    if (seen.has(family.id)) continue;
    seen.add(family.id);
    const variants = family.presets.flatMap(id => templates.get(id) ?? []);
    const template = variants.find(v => matches.has(v.templateId)) ?? t;
    cards.push({ id: "family:" + family.id, family: family.id, label: family.label, template, variants });
  }
  return cards;
}

export interface CatalogOption {
  key: string;
  label: string;
  type: "number" | "select" | "color" | "text";
  value: string | number;
  unit?: string;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
}

/** Share the inspector's defaults and numeric limits without exposing unrelated advanced settings. */
export function getCatalogOptions(t: ComponentTemplate): CatalogOption[] {
  const family = catalogFamilyOf(t.templateId);
  if (!family?.keys || !t.spec.kind) return [];
  const kind = t.spec.kind;
  const fields = getComponentGuide(kind)?.properties ?? [];
  const props = resolveComponentProps({ kind, value: t.spec.value, props: t.spec.props, voltage: null });
  const options: CatalogOption[] = [];
  if (family.id === "led") options.push({
    key: "color", label: "Color", type: "color", value: String(props.color ?? "Red"),
    options: LED_COLOR_PRESETS.map(p => p.name),
  });
  for (const name of family.keys) {
    const def = fields.find(p => p.key === name);
    if (!def) continue;
    const { key, label, type, unit, min, max, step } = def;
    const current = props[key] ?? def.defaultValue;
    options.push({ key, label, type, unit, min, max, step, value: type === "number" ? Number(current) : String(current),
      options: def.options?.map(o => o.value) });
  }
  return options;
}

/** Materialize a stock preset with any allowed electrical overrides. Never mutate the registered template. */
export function configureCatalogPart(t: ComponentTemplate, values: ComponentPropsMap = {}): Omit<BoardSpec, "id"> {
  const spec = { ...structuredClone(t.spec), catalogId: t.templateId };
  const fields = getCatalogOptions(t);
  for (const key of Object.keys(values)) {
    if (!fields.some(f => f.key === key)) throw Error("Unknown option " + key + " for " + t.label);
  }
  if (!fields.length || !spec.kind) return spec;
  const props: ComponentPropsMap = { ...spec.props };
  for (const field of fields) {
    const raw = values[field.key] ?? field.value;
    const text = String(raw).trim();
    if (field.type === "number") {
      const n = Number(text);
      if (!text || !Number.isFinite(n) || n < (field.min ?? -Infinity) || n > (field.max ?? Infinity))
        throw Error(field.label + " must be between " + field.min + " and " + field.max + " " + field.unit);
      props[field.key] = n;
    } else if (field.type === "color") {
      const preset = field.options?.find(c => c.toLowerCase() === text.toLowerCase());
      if (!preset && !/^#[0-9a-f]{6}$/i.test(text)) throw Error("Choose an LED preset or a #RRGGBB color");
      props.color = preset ?? text.toUpperCase();
    } else {
      if (field.options && !field.options.includes(text)) throw Error("Choose a valid " + field.label);
      props[field.key] = text;
    }
  }
  const family = catalogFamilyOf(t.templateId)!;
  if (family.id === "led") {
    spec.value = String(props.color);
    if (values.color !== undefined && values.forwardVoltageV === undefined)
      props.forwardVoltageV = inferLedForwardVoltage(spec.value);
  } else if (family.id === "capacitor") {
    spec.polarized = props.capType === "electrolytic";
    if (spec.polarized !== Boolean(t.spec.polarized)) {
      // Preserve electrical pin IDs but show the right markings for the selected dielectric.
      spec.pins = {
        left: [{ id: "POS", label: spec.polarized ? "+" : "1", role: "other" }],
        right: [{ id: "NEG", label: spec.polarized ? "-" : "2", role: "other" }],
      };
    }
  }
  spec.value = formatValueFromProps(spec.kind, props, spec.value);
  if (spec.value !== t.spec.value && family.id !== "lipo") spec.name = family.label;
  return { ...spec, props };
}

/** Switch registered variants atomically. Preserve placement and user labels, while replacing
 * part-specific pins, model data, power ratings and datasheet identity together. */
export function changeCatalogVariant(spec: WiringSpecInput, boardId: string, catalogId: string): WiringSpecInput {
  const source = spec.boards.find(b => b.id === boardId);
  const family = source?.catalogId && catalogFamilyOf(source.catalogId);
  if (!source || source.template || !family || !family.presets.includes(catalogId))
    throw Error("Choose a preset in the same catalog family as " + boardId);
  if (source.catalogId === catalogId) return spec;
  const catalog = getAllComponentTemplates();
  const current = catalog.find(t => t.templateId === source.catalogId);
  const variant = catalog.find(t => t.templateId === catalogId);
  if (!current || !variant) throw Error("Missing registered catalog variant");
  const before = normalizeWiringSpec(spec);
  const original = before.boardMap.get(boardId)!;
  if (inspectStockGeometry(original, catalog)?.differences)
    throw Error("Restore the custom pin layout before switching presets on " + boardId);
  const { id, rotation, position, width, height, sizeMode, iconId, color, name, subtitle } = source;
  const board: BoardSpec = { ...configureCatalogPart(variant), id, rotation, position, width, height, sizeMode, iconId, color };
  if (name && name !== current.spec.name && name !== current.label) board.name = name;
  if (subtitle && subtitle !== current.spec.subtitle) board.subtitle = subtitle;
  if (source.behaviorProgram) board.behaviorProgram = source.behaviorProgram;
  if (family.id === "lipo" && source.props?.capacityMah !== undefined) {
    board.props = { ...board.props, capacityMah: source.props.capacityMah };
  }
  // Parsing fills defaults and orders keys, including for boards saved by earlier versions.
  const stock = normalizeWiringSpec({ title: "Stock", boards: [{ id, catalogId: current.templateId }] }).boards[0]!;
  if (source.powerProfile !== undefined) {
    if (JSON.stringify(original.powerProfile) !== JSON.stringify(stock.powerProfile)) {
      if (current.spec.powerProfile) throw Error("Reset the custom power profile before switching " + boardId);
      board.powerProfile = source.powerProfile;
    }
  }
  let next = { ...spec, boards: spec.boards.map(b => b === source ? board : b) };
  if (original.pins.length === 2 && original.pins[0]?.id !== stock.pins[0]?.id)
    next = swapComponentPolarityInSpec(next, id);
  const after = normalizeWiringSpec(next);
  if (after.wires.some((w, i) => w.fromRef !== before.wires[i]?.fromRef || w.toRef !== before.wires[i]?.toRef))
    throw Error("Changing this preset would reassign a connected terminal. Use exact pin IDs.");
  return next;
}
