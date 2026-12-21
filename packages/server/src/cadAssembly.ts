import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  printerSchema, cadProbeSchema, cadBodySchema, cadCaseSchema, cadDesignSchema, cadLayoutSchema, computeDiagram, defaultLayout,
  measuredPlacementFields, normalizeWiringSpec, resolveCadAssembly, worldCadAnchors, type CadBody, type CadDesign,
} from "@jumperbench/core";
import type { DiagramSnapshot, DiagramStateStore } from "./store.js";
import { artifactPath, atomicWrite, readStep, runCad, sha, type CadFile } from "./cadWorker.js";

import { backupCad, importStl, readCadBackup } from "./cadTransfer.js";
import { printerCommandSchema, printerProfiles, resolvePrinter } from "./cadProfiles.js";
import { correctionsSchema, loadSchema, reviewCad, sliceCad, type Review } from "./cadWorkflow.js";
import { cadReferences, cadReferencesSchema } from "./cadReferences.js";

const key = z.string().min(1).max(256);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const record = z.record(z.string(), z.unknown());
const actions = ["schema", "inspect", "poll", "edit", "saveLayout", "undo", "redo", "importStep",
  "preview", "validate", "measure", "render", "export", "mesh", "backup", "restore", "references", "importStl", "stress", "workflow", "slice", "profiles"] as const;
export const cadRequest = z.strictObject({
  action: z.enum(actions), diagramId: key, expectedRevision: z.int().nonnegative().optional(),
  patch: record.optional(), layout: record.optional(), token: digest.optional(),
  ids: z.array(key).min(1).max(132).optional(),
  formats: z.array(z.enum(["step", "stl", "3mf"])).min(1).max(3).optional(),
  minWall: z.number().min(0).max(100).optional(), clearance: z.number().min(0).max(100).optional(),
  view: z.enum(["iso", "top", "side", "front"]).optional(),
  reference: record.optional(), load: record.optional(), corrections: record.optional(),
  printer: record.optional(), profileId: z.string().min(1).max(64).optional(), profileVersion: z.int().nonnegative().optional(),
  profile: record.optional(), layer: z.int().min(1).max(5000).optional(),
  path: z.string().max(1024).optional(), base64: z.string().max(45 * 1024 * 1024).optional(),
});
type Request = z.infer<typeof cadRequest>;
export type CadSnapshot = Extract<ReturnType<typeof describe>, { design: CadDesign }>;
export type CadReferenceGuide = ReturnType<typeof reference>;
const patchSchema = z.strictObject({
  board: record.optional(),
  edits: z.record(key, record.nullable()).optional(),
  upsert: z.array(cadBodySchema).max(128).optional(),
  remove: z.array(key).max(128).optional(),
  enclosure: cadCaseSchema.nullable().optional(), probes: z.array(cadProbeSchema).max(48).optional(),
});

function reference() {
  return {
    coordinates: "Millimetres from board top center. X right, Y back, Z up. Angles clockwise around Z. Body and feature origins are base centers. Box width X, depth Y. Height extrudes along axis (default +Z). X extrusion maps width to -Z and depth to Y. Y extrusion maps width to X and depth to -Z. Apply yaw after axis alignment.",
    editing: "Inspect first. Supply expectedRevision for mutations. edit.patch merges board fields and per-component edits (null resets one). upsert replaces whole bodies by id, remove takes body IDs. enclosure replaces the case or null removes it. Pass patch to validate, measure or render to try edits without saving. Preview publishes meshes to the viewer. Undo and redo affect mechanical edits only.",
    references: "Components default to estimated boxes or cylinders. A reference with matching component id replaces it relative to the component pose. Binding is retained if the component disappears. To detach, upsert with binding standalone and a board-relative pose. Other IDs use letters/digits/_/- and may attach via attachedTo and optional anchor. Anchor coordinates are local. Case openings can also follow anchors. For STEP use importStep with path relative to linked workspace or base64, then its assetId. Imported origin is retained.",
    limitations: "Accuracy labels require evidence except estimated. Verify physical dimensions, connector access and printer allowances. Geometry checks do not certify a physical print.",
    example: { action: "edit", expectedRevision: 0, patch: { upsert: [
      { id: "washer", role: "printable", label: "Spacer", x: 0, y: 0, z: 10, angle: 0, accuracy: "estimated",
        features: [{ op: "add", shape: "cylinder", radius: 4, height: 3 },
          { op: "cut", shape: "cylinder", radius: 1.7, height: 5, z: -1 }] },
    ] } },
    library: cadReferencesSchema(), profile: z.toJSONSchema(printerSchema), corrections: z.toJSONSchema(correctionsSchema),
    printer: z.toJSONSchema(printerCommandSchema),
    profiles: "Use profiles with printer {op:'list'} for presets and custom settings. Set expectedVersion inside printer for writes. Pass profileId with optional profileVersion to workflow or slice, or supply inline profile fields. Omitting both uses the library default. Profile changes never resize parts.",
    workflow: "Run workflow with expectedRevision and optional patch to publish review, slice, image tokens and zip. Named corrections are opt-in. Use slice for one-off layer previews, profile.engine prusa for toolpaths. Manufacturing warnings and estimated inputs need human review. backup returns portable CAD data, restore replaces CAD history from base64 backup. importStl accepts closed millimetre STL as base64 from Blender.",
    load: z.toJSONSchema(loadSchema),
    stress: "Specify one body id via ids and load with fixed and loaded extreme faces, XYZ force in N, element size meshMm, modulus youngMPa and Poisson ratio. Linear-elastic screening only.",
    design: z.toJSONSchema(cadDesignSchema), patch: z.toJSONSchema(patchSchema),
  };
}

interface Record3D {
  version: 1;
  revision: number;
  circuit: string;
  design: CadDesign;
  past: CadDesign[];
  future: CadDesign[];
  preview?: { meshes: CadFile[]; report: Record<string, unknown> };
  exports?: CadFile[];
  review?: Review;
}
function circuitKey(snap: DiagramSnapshot) {
  // A title can supply initial perfboard dimensions. Ignore only its display text.
  const { title, ...spec } = snap.spec;
  const { width, depth } = defaultLayout(title ?? "").board;
  return "v2:" + sha(JSON.stringify([spec, width, depth, snap.savedState?.boardPositions]));
}

async function matchesCircuit(key: string, snap: DiagramSnapshot, store: DiagramStateStore) {
  const current = circuitKey(snap);
  if (key.startsWith("v2:")) return key === current;
  // Pre-release archives included the full title. Try known names against the
  // current spec and positions, never substituting an earlier circuit or layout.
  const legacy = (spec: DiagramSnapshot["spec"]) => sha(JSON.stringify([spec, snap.savedState?.boardPositions]));
  if (key === legacy(snap.spec)) return true;
  return (await store.historicalTitles(snap.diagramId)).some(title => {
    const spec = { ...snap.spec, title };
    return key === legacy(spec) && circuitKey({ ...snap, spec }) === current;
  });
}

function bindReference(body: CadBody, component: boolean) {
  if (body.role === "reference" && !body.attachedTo && !body.binding)
    body.binding = component ? "component" : "standalone";
}

function bindJournal(state: Pick<Record3D, "design" | "past" | "future">, snap: DiagramSnapshot, stale: boolean) {
  const ids = new Set(snap.spec.boards.map(b => b.id));
  // Older designs inferred binding from id. If the original circuit is unavailable,
  // require confirmation before interpreting a possible local offset as a world pose.
  for (const design of [state.design, ...state.past, ...state.future])
    for (const body of design.bodies) bindReference(body, stale || ids.has(body.id));
}
const computed = (snap: DiagramSnapshot) => computeDiagram(normalizeWiringSpec(snap.spec),
  { boardPositionOverrides: snap.savedState?.boardPositions });
const stateFile = (root: string) => path.join(root, "assembly.json");
const assetFile = (root: string, id: string) => path.join(root, digest.parse(id) + ".step");

async function load(root: string, snap: DiagramSnapshot): Promise<Record3D> {
  try {
    const state: Record3D = JSON.parse(await fs.readFile(stateFile(root), "utf8"));
    if (state.version !== 1) throw Error("Unsupported assembly data version.");
    state.design = cadDesignSchema.parse(state.design);
    return state;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    const layout = cadLayoutSchema.parse(defaultLayout(snap.spec.title ?? "", snap.spec.description));
    return { version: 1, revision: 0, circuit: circuitKey(snap), design: { layout, bodies: [] }, past: [], future: [] };
  }
}

function describe(snap: DiagramSnapshot, state: Record3D, poll = false) {
  const stale = state.circuit !== circuitKey(snap);
  const summary = { revision: state.revision, diagramRevision: snap.revision, stale,
    hasPreview: !!state.preview && !stale, canUndo: !!state.past.length, canRedo: !!state.future.length };
  if (poll) return summary;
  const details = { ...summary, design: state.design, components: undefined, resolutionError: undefined,
    preview: stale ? undefined : state.preview,
    review: stale ? undefined : state.review, exports: stale ? undefined : state.exports };
  try {
    const { bodies } = resolveCadAssembly(computed(snap), state.design);
    return { ...details, components: bodies.map(body => ({
      id: body.id, label: body.label, role: body.role, x: body.x, y: body.y, z: body.z, angle: body.angle,
      accuracy: body.accuracy, source: body.source, worldAnchors: worldCadAnchors(body),
      envelope: !state.design.bodies.some(b => b.id === body.id) ? body.features[0] : undefined,
    })) };
  } catch (e) {
    // Keep the design editable when an electrical change removes an attachment target.
    return { ...details, resolutionError: (e as Error).message };
  }
}

function edited(previous: CadDesign, snap: DiagramSnapshot, input: unknown): CadDesign {
  const patch = patchSchema.parse(input);
  const layout = structuredClone(previous.layout);
  layout.board = { ...layout.board, ...patch.board };
  const edits = new Map(Object.entries(layout.edits));
  for (const [id, update] of Object.entries(patch.edits ?? {})) {
    if (update === null) { edits.delete(id); continue; }
    if (!snap.spec.boards.some(b => b.id === id)) throw Error("Unknown circuit component: " + id);
    const next = { ...edits.get(id), ...update };
    // A past measurement does not establish the dimensions of newly edited geometry.
    if (!update.accuracy && measuredPlacementFields.some(field => field in update)) {
      next.accuracy = "estimated";
      if (!update.source) delete next.source;
    }
    edits.set(id, next);
  }
  layout.edits = Object.fromEntries(edits);
  const bodies = new Map(previous.bodies.map(b => [b.id, b]));
  for (const id of patch.remove ?? []) if (!bodies.delete(id)) throw Error("Unknown custom body: " + id);
  for (const body of patch.upsert ?? []) {
    const prior = bodies.get(body.id)?.binding;
    bindReference(body, prior ? prior === "component" : snap.spec.boards.some(b => b.id === body.id));
    bodies.set(body.id, body);
  }
  const enclosure = patch.enclosure === undefined ? previous.enclosure : patch.enclosure ?? undefined;
  return cadDesignSchema.parse({ layout, bodies: [...bodies.values()], enclosure, probes: patch.probes ?? previous.probes });
}

function sharedLayout(previous: CadDesign["layout"], input: unknown) {
  const layout = cadLayoutSchema.parse(input);
  for (const [id, next] of Object.entries(layout.edits)) {
    const prior = previous.edits[id];
    if (prior?.source && prior.source === next.source && prior.accuracy === next.accuracy &&
        measuredPlacementFields.some(field => prior[field] !== next[field])) {
      next.accuracy = "estimated";
      delete next.source;
    }
  }
  return layout;
}

async function assetsFor(root: string, design: CadDesign) {
  const assets: Record<string, string> = {};
  for (const body of design.bodies) if (body.assetId && !assets[body.assetId]) {
    const file = assetFile(root, body.assetId);
    const bytes = await fs.readFile(file).catch(() => { throw Error("Missing STEP asset for " + body.id); });
    if (sha(bytes) !== body.assetId) throw Error("STEP asset has changed.");
    assets[body.assetId] = file;
  }
  return assets;
}

function checkRevision(expected: number | undefined, state: Record3D) {
  if (expected !== state.revision) throw Error("Inspect the assembly and pass expectedRevision " + state.revision + " before submitting this change.");
}

export class CadAssemblyService {
  constructor(private store: DiagramStateStore) {}

  async request(input: unknown, onBeforeChange?: (design: CadDesign) => void): Promise<Record<string, unknown>> {
    const req = cadRequest.parse(input);
    const { action, diagramId } = req;
    if (action === "schema") return reference();
    if (action === "profiles") return { ...await printerProfiles(this.store, diagramId, req.printer) };
    const root = path.join(this.store.dataDirectory, "cad", sha(diagramId));
    const snap = await this.store.getSnapshot(diagramId);
    if (!snap) throw Error("Open a saved circuit before editing its assembly.");
    const state = await load(root, snap);
    const matches = await matchesCircuit(state.circuit, snap, this.store);
    if (matches) state.circuit = circuitKey(snap);
    // Preserve unbound legacy references until restore can match the original circuit.
    if (action === "backup") return backupCad(root, diagramId, state);
    bindJournal(state, snap, !matches);
    // The MCP adapter compares the exact revision used by this transaction.
    // A separate inspect call could race with another editor.
    onBeforeChange?.(state.design);
    if (action === "inspect" || action === "poll") return describe(snap, state, action === "poll");
    if (action === "references") return cadReferences(this.store, diagramId, req.reference);
    if (action === "importStl") return importStl(root, req.base64);
    if (action === "mesh") {
      const file = [...(state.preview?.meshes ?? []), ...(state.exports ?? []), ...(state.review?.images ?? []), state.review?.bundle].find(f => f && f.token === req.token);
      if (!file || circuitKey(snap) !== state.circuit) throw Error("Unknown or stale assembly file.");
      const bytes = await fs.readFile(artifactPath(root, file));
      if (sha(bytes) !== file.token) throw Error("Assembly file changed. Rebuild the model.");
      return { ...file, base64: bytes.toString("base64") };
    }
    if (action === "importStep") return this.importStep(root, req);
    if (req.patch && !["edit", "validate", "measure", "render", "slice", "workflow", "stress"].includes(action))
      throw Error("Supply patch to edit or try it with validate, measure or render.");
    if (!["validate", "measure", "render", "slice", "stress"].includes(action) || req.expectedRevision !== undefined)
      checkRevision(req.expectedRevision, state);

    const publish = async () => {
      if (Buffer.byteLength(JSON.stringify(state.design)) > 2 * 1024 * 1024) throw Error("CAD design exceeds 2 MiB.");
      await fs.mkdir(root, { recursive: true });
      return this.store.withLockedSnapshot(diagramId, async current => {
        if (circuitKey(current) !== circuitKey(snap)) throw Error("Circuit changed during CAD operation. Inspect and retry.");
        checkRevision(req.expectedRevision, await load(root, current));
        state.revision++;
        state.circuit = circuitKey(snap);
        await atomicWrite(stateFile(root), JSON.stringify(state));
      });
    };
    if (action === "restore") {
      const archive = await readCadBackup(root, req.base64);
      if (archive.diagramId !== diagramId || !await matchesCircuit(archive.circuit, snap, this.store))
        throw Error("Restore the matching circuit and placements first. This archive belongs to another circuit state.");
      bindJournal(archive.journal, snap, false);
      resolveCadAssembly(computed(snap), archive.journal.design);
      Object.assign(state, archive.journal);
      delete state.preview;
      delete state.review;
      delete state.exports;
      await publish();
      return describe(snap, state);
    }
    if (action === "edit" || action === "saveLayout" || action === "undo" || action === "redo") {
      const previous = state.design;
      if (action === "undo" || action === "redo") {
        const undo = action === "undo";
        const target = (undo ? state.past : state.future).pop();
        if (!target) throw Error("No mechanical change to " + action);
        (undo ? state.future : state.past).push(previous);
        state.design = cadDesignSchema.parse(target);
      } else {
        state.design = action === "edit" ? edited(previous, snap, req.patch)
          : { ...previous, layout: sharedLayout(previous.layout, req.layout) };
        state.past = [...state.past.slice(-9), previous];
        state.future = [];
      }
      if (Buffer.byteLength(JSON.stringify(state.design)) > 2 * 1024 * 1024) throw Error("CAD design exceeds 2 MiB.");
      resolveCadAssembly(computed(snap), state.design);
      await assetsFor(root, state.design);
      delete state.preview;
      delete state.review;
      delete state.exports;
      await publish();
      return describe(snap, state);
    }
    if (action === "measure" && (req.ids?.length !== 2 || req.ids[0] === req.ids[1]))
      throw Error("Choose two distinct body ids for measurement.");
    if (action === "export" && circuitKey(snap) !== state.circuit)
      throw Error("This circuit changed. Rebuild its preview before exporting.");
    const trial = req.patch !== undefined;
    const design = trial ? edited(state.design, snap, req.patch) : state.design;
    const diagram = computed(snap);
    const assembly = resolveCadAssembly(diagram, design);
    const assets = await assetsFor(root, design);
    if (action === "slice" || action === "workflow") {
      const opts = { ids: req.ids, clearance: req.clearance, minWall: req.minWall, layer: req.layer,
        ...await resolvePrinter(this.store, diagramId, req), corrections: correctionsSchema.optional().parse(req.corrections) };
      if (action === "slice")
        return { revision: state.revision, trial, ...await sliceCad(root, { ...assembly, assets }, opts) };
      const outcome = await reviewCad(root, diagram, design, assets, opts);
      if (JSON.stringify(state.design) !== JSON.stringify(outcome.design)) {
        state.past = [...state.past.slice(-9), state.design];
        state.future = [];
      }
      Object.assign(state, outcome);
      await publish();
      return describe(snap, state);
    }
    if (action === "stress") {
      if (req.ids?.length !== 1) throw Error("Choose a single body for stress analysis.");
      const loadCase = loadSchema.parse(req.load);
      const file = await runCad(root, { ...assembly, assets, action: "export", ids: req.ids, formats: ["step"] });
      if (!file.files.length) return { geometry: file.report, reason: "Resolve interference first." };
      const study = await runCad(root, { action: "stress", path: artifactPath(root, file.files[0]!), load: loadCase }, "engineering");
      return { revision: state.revision, trial, id: req.ids[0], load: loadCase, report: study.report };
    }
    const previousReview = action === "preview" && circuitKey(snap) === state.circuit ? state.review : undefined;
    const minWall = req.minWall ?? previousReview?.minWall;
    const clearance = req.clearance ?? previousReview?.clearance;
    const { report, files, image } = await runCad(root, {
      ...assembly, assets, action, ids: action === "preview" ? undefined : req.ids,
      formats: req.formats, minWall, clearance, view: req.view,
    });
    if (action === "preview") {
      if (!files.length) throw Error("The CAD worker returned no visible bodies.");
      if (circuitKey(snap) !== state.circuit) delete state.exports;
      if (!previousReview || previousReview.minWall !== minWall || previousReview.clearance !== clearance ||
          JSON.stringify(state.preview?.report) !== JSON.stringify(report)) delete state.review;
      state.preview = { meshes: files, report };
      await publish();
      return describe(snap, state);
    }
    if (action === "export" && files.length) {
      delete state.review;
      state.exports = files;
      await publish();
    }
    return { revision: state.revision, diagramRevision: snap.revision, trial, report, files, ...(image && { image }) };
  }

  private async importStep(root: string, req: Request) {
    if (Boolean(req.path) === Boolean(req.base64)) throw Error("Provide either a linked STEP path or base64 STEP data.");
    const bytes = req.path ? await readStep(await this.store.getWorkspace(req.diagramId), req.path)
      : Buffer.from(req.base64!, "base64");
    if (bytes.length > 32 * 1024 * 1024 || !bytes.subarray(0, 256).toString("ascii").includes("ISO-10303-21"))
      throw Error("Expected a STEP file up to 32 MiB.");
    const assetId = sha(bytes);
    await fs.mkdir(root, { recursive: true });
    const temp = await fs.mkdtemp(path.join(root, "import-"));
    try {
      const file = assetFile(temp, assetId);
      await atomicWrite(file, bytes);
      const { report } = await runCad(root, { action: "import", assets: { [assetId]: file } });
      await atomicWrite(assetFile(root, assetId), bytes);
      return { assetId, report };
    } finally { await fs.rm(temp, { recursive: true, force: true, maxRetries: 3 }); }
  }
}
