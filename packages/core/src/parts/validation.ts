import { getPartFirmwareConnections } from "./firmware.js";
import { getPartCableReturn, getPartPowerConnections, getPartPowerLoads } from "./power.js";
import { getAllComponentTemplates, listComponentDefinitions, getPartDefinition, getPartPowerSources, getPartSimulation } from "./registry.js";
import type { ComponentDefinition, PartConnections, PartIconSource } from "./types.js";
import { listBoardDatabaseEntries, getBoardDatabaseEntry } from "../boardDatabase.js";
import { getBoardSilhouette, resolveBoardSilhouette } from "../boardSilhouettes.js";
import { normalizeWiringSpec } from "../schema.js";
import type { NormalizedBoard } from "../schema.js";
import { computeDiagram } from "../router.js";
import { renderDiagramSvg } from "../renderSvg.js";
import { DEFAULT_SIMULATION_INPUT, simulateDiagram } from "../simulate.js";
import { getPartTraceConnections } from "../trace.js";
import { PART_CATEGORIES } from "./categories.js";

/** Validate the effective definitions used at runtime, including model overrides. */
export function validatePartCatalog(): string[] {
  const errors = new Set<string>(), ids = new Set<string>();
  const categories = new Set<string>(PART_CATEGORIES.map(category => category.id));
  const fail = (context: string, message: string) => errors.add(`${context}: ${message}`);
  const validateDefinition = (definition: ComponentDefinition | undefined, context: string, source?: PartIconSource) => {
    const keys = new Set<string>();
    for (const property of definition?.guide?.properties ?? []) {
      if (!property.key.trim() || keys.has(property.key)) fail(context, `duplicate or empty property ${property.key}`);
      keys.add(property.key);
      if (property.type === "number") {
        const value = Number(property.defaultValue);
        if (!Number.isFinite(value) || (property.min !== undefined && (!Number.isFinite(property.min) || value < property.min)) ||
          (property.max !== undefined && (!Number.isFinite(property.max) || value > property.max)) ||
          (property.step !== undefined && (!Number.isFinite(property.step) || property.step <= 0))) fail(`${context}.${property.key}`, "invalid default or range");
      }
      if (property.type === "select" && (!property.options?.some(option => option.value === String(property.defaultValue)) ||
        new Set(property.options.map(option => option.value)).size !== property.options.length)) fail(`${context}.${property.key}`, "invalid select options or default");
    }
    const icon = typeof definition?.icon === "function" ? definition.icon(source ?? { kind: definition.kind }) : definition?.icon;
    if (icon) {
      const box = (icon.viewBox ?? "0 0 24 24").trim().split(/[\s,]+/).map(Number);
      if (box.length !== 4 || !box.every(Number.isFinite) || box[2]! <= 0 || box[3]! <= 0 || !icon.paths.length ||
        icon.paths.some(path => !path.trim() || /NaN|Infinity/.test(path))) fail(context, "invalid catalog icon");
    }
  };
  const validatePairs = (board: NormalizedBoard, pairs: PartConnections, context: string, feature: string) => {
    const ids = new Set(board.pins.map(pin => pin.id));
    for (const [a,b] of pairs) if (!ids.has(a) || !ids.has(b)) fail(context, `${feature} references missing terminal ${!ids.has(a) ? a : b}`);
  };
  const validateBoard = (board: NormalizedBoard, context: string) => {
    const definition = getPartDefinition(board);
    validateDefinition(definition, context, board);
    const measured = definition?.measure?.(board);
    if (measured && (!Number.isFinite(measured.width) || measured.width <= 0 || !Number.isFinite(measured.height) || measured.height <= 0)) fail(context, "invalid measured dimensions");
    const height = definition?.minHeight?.(board);
    if (height !== undefined && (!Number.isFinite(height) || height <= 0)) fail(context, "invalid minimum height");
    for (const pitch of [definition?.pinPitch, definition?.terminals?.pitch]) if (pitch !== undefined && (!Number.isFinite(pitch) || pitch <= 0)) fail(context, "invalid terminal pitch");
    const pins = new Set(board.pins.map(pin => pin.id));
    if (!pins.size) fail(context, "no terminals");
    if (pins.size !== board.pins.length) fail(context, "duplicate terminal IDs");
    const order = definition?.terminals?.order?.(board);
    if (order && (order.length !== pins.size || new Set(order).size !== pins.size || order.some(id => !pins.has(id)))) fail(context, "terminal policy must preserve every pin ID exactly once");
    validatePairs(board, getPartTraceConnections(board), context, "trace");
    validatePairs(board, getPartFirmwareConnections(board), context, "firmware");
    if (definition?.firmwarePassThrough === true && board.pins.length !== 2) fail(context, "firmware pass-through requires explicit terminal pairs for non-pair parts");
    for (const pin of board.pins) getPartCableReturn(board, pin.id);
    const model = getPartSimulation(board);
    for (const closed of [false,true]) {
      const input = { ...DEFAULT_SIMULATION_INPUT, switchClosed: { [board.id]: closed } };
      validatePairs(board, getPartPowerConnections(board, input), context, "power path");
      if (model) {
        validatePairs(board, model.connections(board, input), context, "simulation");
        validatePairs(board, model.continuity?.(board, input) ?? [], context, "continuity");
      }
    }
    const power = definition?.power;
    const draw = power?.draw?.(board);
    if (draw && (!Number.isFinite(draw.typicalMa) || draw.typicalMa < 0 || !Number.isFinite(draw.peakMa) || draw.peakMa < draw.typicalMa)) fail(context, "invalid power draw ratings");
    const loadPins = new Set<string>();
    for (const load of getPartPowerLoads(board)) {
      if (!pins.has(load.pinId)) fail(context, `power load references missing terminal ${load.pinId}`);
      if (loadPins.has(load.pinId)) fail(context, `duplicate power load terminal ${load.pinId}`);
      loadPins.add(load.pinId);
      if (!Number.isFinite(load.typicalMa) || load.typicalMa < 0 || !Number.isFinite(load.peakMa) || load.peakMa < load.typicalMa) fail(context, "invalid input load ratings");
    }
    const sourcePins = new Set<string>();
    const sharedRails = new Map<string, { voltageV: number; maxCurrentMa?: number }>();
    for (const source of getPartPowerSources(board)) {
      if (sourcePins.has(source.pinId)) fail(context, `duplicate power source terminal ${source.pinId}`);
      sourcePins.add(source.pinId);
      if (source.railId !== undefined) {
        if (!source.railId.trim()) fail(context, "empty power rail ID");
        const shared = sharedRails.get(source.railId);
        if (shared && (shared.voltageV !== source.voltageV || shared.maxCurrentMa !== source.maxCurrentMa)) fail(context, `inconsistent ratings for shared rail ${source.railId}`);
        sharedRails.set(source.railId, source);
      }
      if (!pins.has(source.pinId)) fail(context, `power source references missing terminal ${source.pinId}`);
      if (!Number.isFinite(source.voltageV) || source.maxCurrentMa !== undefined && (!Number.isFinite(source.maxCurrentMa) || source.maxCurrentMa <= 0)) fail(context, "invalid power source ratings");
    }
  };

  for (const definition of listComponentDefinitions()) {
    validateDefinition(definition, definition.kind);
    if (definition.defaultPins) {
      try {
        const board = normalizeWiringSpec({ title: definition.kind, boards: [{ id: "part", kind: definition.kind }], wires: [] }).boards[0]!;
        validateBoard(board, definition.kind);
      } catch (error) { fail(definition.kind, error instanceof Error ? error.message : String(error)); }
    }
  }
  for (const item of getAllComponentTemplates()) {
    const key = item.templateId;
    if (ids.has(key)) fail(key, "duplicate catalog ID");
    ids.add(key);
    if (!categories.has(item.category)) fail(key, `unknown category ${item.category}`);
    if (item.manufacturer && !item.datasheetUrl) fail(key, "manufacturer preset needs a source");
    if (item.datasheetUrl && !/^https?:\/\//.test(item.datasheetUrl)) fail(key, "invalid source URL");
    if (item.spec.template && !getBoardDatabaseEntry(item.spec.template)) fail(key, `missing board template ${item.spec.template}`);
    try {
      const diagram = normalizeWiringSpec({ title:key, boards:[{...item.spec,id:"part"}], wires:[] });
      const board = diagram.boards[0]!;
      validateBoard(board, key);
      if (board.visual !== "auto" && !getBoardSilhouette(board.visual)) fail(key, `missing artwork ${board.visual}`);
      if (!getBoardSilhouette(resolveBoardSilhouette(board))) fail(key, "unresolved board artwork");
      try {
        const computed = computeDiagram(diagram);
        for (const theme of ["light","dark"] as const) {
          if (/\b(?:x|y|cx|cy|x1|x2|y1|y2|r|rx|ry|width|height|d|points|transform|viewBox)="[^"]*(?:NaN|Infinity)/.test(renderDiagramSvg(computed,{theme}))) fail(key, `invalid ${theme} artwork coordinates`);
        }
      } catch (error) { fail(key, error instanceof Error ? error.message : String(error)); }
      try {
        const simulation = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
        if (!Number.isFinite(simulation.totalCurrentMa) || Object.values(simulation.pinVoltages).some(value => value !== null && !Number.isFinite(value))) fail(key, "invalid simulation values");
      } catch (error) { fail(key, error instanceof Error ? error.message : String(error)); }
    } catch (error) { fail(key, error instanceof Error ? error.message : String(error)); }
  }
  for (const board of listBoardDatabaseEntries()) {
    try {
      // Validate one-line specs as well as explicit catalog aliases; both must hydrate the same model defaults.
      const normalized = normalizeWiringSpec({title:board.id,boards:[{id:"part",template:board.id}],wires:[]}).boards[0]!;
      validateBoard(normalized,board.id);
      const pins = new Set(normalized.pins.map(pin => pin.id));
      for (const id of Object.keys(board.firmware?.pins ?? {})) if (!pins.has(id)) fail(board.id, `firmware mapping references missing pin ${id}`);
    } catch (error) { fail(board.id, error instanceof Error ? error.message : String(error)); }
  }
  return [...errors];
}
