import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  cadAnchorSchema, cadBodySchema, cadFeatureSchema, defaultLayout,
  listBoardDatabaseEntries, type CadBody,
} from "@jumperbench/core";
import type { DiagramStateStore } from "./store.js";
import { atomicWrite, runCad, sha } from "./cadWorker.js";
import { fetchSource, readSource, reconstruct, vendorSources } from "./cadSources.js";

const text = z.string().trim().min(1).max(256);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const length = z.number().min(0.01).max(5000);
const pixel = z.tuple([z.number().min(0).max(1280), z.number().min(0).max(1280)]);
const size = z.tuple([length, length, length]);
const label = z.strictObject({ model: text, revision: text, template: text.optional(),
  manufacturer: text.optional(), sku: text.optional() });
const file = { path: z.string().max(1024).optional(), base64: z.string().max(45 * 1024 * 1024).optional() };
const source = z.string().trim().min(1).max(1024);
const anchors = z.array(cadAnchorSchema).max(256).optional();
const request = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("schema") }),
  z.strictObject({ op: z.literal("identify"), componentId: text.optional(), query: text.optional() }),
  z.strictObject({ op: z.literal("search"), query: text.optional(), offset: z.int().nonnegative().optional() }),
  z.strictObject({ op: z.literal("get"), key: hash }),
  z.strictObject({ op: z.literal("apply"), key: hash, componentId: text }),
  z.strictObject({ op: z.literal("acquire"), vendorId: z.literal("pico-r3"), file: z.enum(["step", "drawing"]) }),
  z.strictObject({ op: z.literal("step"), ...file, label, source, anchors }),
  z.strictObject({ op: z.literal("image"), ...file }),
  z.strictObject({
    op: z.literal("photo"), ...file, label, source, height: length,
    calibration: z.union([
      z.strictObject({ from: pixel, to: pixel, mm: length }),
      z.strictObject({ corners: z.tuple([pixel, pixel, pixel, pixel]), size: z.tuple([length, length]) }),
    ]),
    outline: z.array(pixel).min(3).max(256).optional(),
    holes: z.array(z.strictObject({ center: pixel, edge: pixel })).max(64).optional(),
    marks: z.array(z.strictObject({
      id: z.string().min(1).max(100), pixel, z: z.number().min(-5000).max(5000),
      angle: z.number().min(-360).max(360).optional(),
    })).max(128).optional(),
    contrast: z.number().min(1).max(440).optional(), simplify: z.number().min(.25).max(32).optional(),
  }),
  z.strictObject({
    op: z.literal("save"), label, source, anchors,
    features: z.array(cadFeatureSchema).min(1).max(128),
    accuracy: z.enum(["estimated", "reconstructed", "measured"]),
  }),
  z.strictObject({
    op: z.literal("verify"), key: hash, measuredSize: size, tolerance: length,
    instrument: text, sample: text, date: z.iso.date(), source,
    measuredAnchors: z.array(z.strictObject({ id: text,
      position: z.tuple([z.number(), z.number(), z.number()]), tolerance: length,
    })).min(1).max(256).optional(),
  }),
]);
const bounds = z.strictObject({
  size, min: z.tuple([z.number(), z.number(), z.number()]), max: z.tuple([z.number(), z.number(), z.number()]),
});
const geometry = z.object({ bounds, solids: z.int().positive(), volume: z.number().positive() });
const entry = z.strictObject({
  label, geometry, body: cadBodySchema, evidence: z.record(z.string(), z.unknown()),
});

type Entry = z.infer<typeof entry>;
type Label = z.infer<typeof label>;

export function cadReferencesSchema() {
  return {
    workflow: "Use identify to look up a circuit component or markings. acquire fetches only digest-pinned vendor resources. Use image for annotated pixel coordinates before photo. step/photo/save/acquire step store immutable reusable entries. Use verify with actual measurements. apply returns an edit patch for review and does not change the circuit or assembly.",
    sources: vendorSources,
    coordinates: "Millimetres. For photos use the returned image view with top-left origin, right X, down Y. Scale from a known span or four clockwise rectangle corners from top left. Height and anchor Z must be supplied. No hidden detail is inferred.",
    schema: z.toJSONSchema(request, { reused: "ref" }),
  };
}

function summarize(key: string, item: Entry) {
  return { key, ...item.label, accuracy: item.body.accuracy, source: item.body.source,
    size: item.geometry.bounds.size, anchorCount: item.body.anchors?.length ?? 0,
    envelopeChecked: Boolean(item.evidence.measurement) };
}

function terms(value: string) {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

async function readEntry(root: string, key: string) {
  const data = await fs.readFile(path.join(root, key + ".json")).catch(() => { throw Error("Unknown reference key."); });
  if (sha(data) !== key) throw Error("Reference record changed since it was saved.");
  return entry.parse(JSON.parse(data.toString("utf8")));
}

async function saveEntry(root: string, input: Entry) {
  const item = entry.parse(input);
  const data = JSON.stringify(item);
  if (Buffer.byteLength(data) > 1024 * 1024) throw Error("Reference record exceeds 1 MiB.");
  const key = sha(data);
  await atomicWrite(path.join(root, key + ".json"), data);
  return { key, ...item };
}

async function* entries(root: string) {
  for (const file of (await fs.readdir(root)).sort()) {
    if (!/^[0-9a-f]{64}\.json$/.test(file)) continue;
    const key = file.slice(0, 64);
    yield { key, item: await readEntry(root, key) };
  }
}

async function photoCandidates(root: string, digest: string, visual: unknown) {
  const candidates = [];
  for await (const { key, item } of entries(root)) {
    const prior = item.evidence.visual;
    if (typeof prior !== "string" || typeof visual !== "string" || !/^[a-f0-9]{16}$/.test(prior)) continue;
    const distance = (BigInt("0x" + prior) ^ BigInt("0x" + visual)).toString(2).replaceAll("0", "").length;
    const exactFile = item.evidence.digest === digest;
    if (exactFile || distance <= 8) candidates.push({ ...summarize(key, item), exactFile, distance });
  }
  return candidates.sort((a, b) => Number(b.exactFile) - Number(a.exactFile) || a.distance - b.distance).slice(0, 8);
}

async function search(root: string, query: string, offset = 0) {
  const words = terms(query);
  const matches = [];
  for await (const { key, item } of entries(root)) {
    const candidate = terms(Object.values(item.label).join(" "));
    if (words.every(w => candidate.includes(w))) matches.push(summarize(key, item));
  }
  return { matches: matches.slice(offset, offset + 30), total: matches.length };
}

function identify(template: string | undefined, query: string) {
  const words = [...new Set(terms(query))];
  return listBoardDatabaseEntries().map(b => {
    const candidate = terms([b.id, b.sku, b.model, b.revision, b.manufacturer, b.silkscreenModel,
      ...(b.searchTerms ?? [])].join(" "));
    const matched = words.filter(w => candidate.includes(w));
    const exact = b.id === template;
    return { template: b.id, manufacturer: b.manufacturer, model: b.model, revision: b.revision, sku: b.sku,
      datasheetUrl: b.datasheetUrl, exact, matched,
      vendorIds: Object.entries(vendorSources).filter(([, s]) => s.template === b.id).map(([id]) => id) };
  }).filter(b => b.exact || (words.length > 0 && b.matched.length === words.length))
    .sort((a, b) => Number(b.exact) - Number(a.exact)).slice(0, 12);
}

async function prepareStep(root: string, cwd: string, bytes: Buffer) {
  const assetId = sha(bytes);
  const file = path.join(cwd, "check.step");
  await atomicWrite(file, bytes);
  const { report } = await runCad(cwd, { action: "import", assets: { [assetId]: file } });
  const shape = geometry.parse(report);
  await atomicWrite(path.join(root, assetId + ".step"), bytes);
  return { assetId, shape };
}

function makeBody(label: Label, source: string, fields: Partial<CadBody>) {
  return cadBodySchema.parse({ id: "reference", label: label.model, role: "reference", x: 0, y: 0, z: 0, angle: 0,
    features: [], source, accuracy: "estimated", ...fields });
}

async function photoImage(cwd: string) {
  return { mimeType: "image/png", data: (await fs.readFile(path.join(cwd, "view.png"))).toString("base64") };
}

async function vendorStep(root: string, cwd: string, bytes: Buffer) {
  const { model, revision, sku, template, pcb, step, drawing } = vendorSources["pico-r3"];
  // STEP writers include timestamps. Reuse a previously checked, intact
  // normalization of the same pinned revision rather than accumulating copies.
  for await (const { key, item } of entries(root)) {
    if (item.evidence.type !== "manufacturer" || item.evidence.measurement ||
        item.label.template !== template || item.label.revision !== revision ||
        (item.evidence.step as { digest?: string })?.digest !== step.digest || !item.body.assetId) continue;
    const stored = await fs.readFile(path.join(root, item.body.assetId + ".step")).catch(() => undefined);
    if (stored && sha(stored) === item.body.assetId) return { key, ...item };
  }
  const record = { manufacturer: "Raspberry Pi", model, revision, sku, template };
  const checked = await reconstruct(cwd, { op: "pico" }, bytes);
  const { assetId, shape } = await prepareStep(root, cwd, await fs.readFile(path.join(cwd, "prepared.step")));
  const target = [21, 52.3, 3.73];
  if (shape.solids !== 17 || shape.bounds.size.some((v, i) => Math.abs(v - target[i]!) > 0.005))
    throw Error("Normalized STEP dimensions disagree with the reviewed Pico R3 model.");
  const body = makeBody(record, step.url, {
    assetId, accuracy: "manufacturer",
    anchors: [-5.7, 5.7].flatMap((x, i) => [-23.5, 23.5].map((y, j) => ({
      id: "mount-" + (i * 2 + j + 1), x, y, z: 0, angle: 0,
      accuracy: "manufacturer" as const, source: drawing.url + "#page=7",
    }))),
  });
  return saveEntry(root, { label: record, body, geometry: shape, evidence: {
    type: "manufacturer", step, drawing, pcb, ...checked,
    alignment: "Rotate +90 degrees about X, translate (-10.5, -25.5, 0.5). PCB underside at Z=0. USB faces +Y.",
    limits: "Checked against vendor CAD and drawing. No physical specimen measured.",
  } });
}

export async function cadReferences(store: DiagramStateStore, diagramId: string, input: unknown): Promise<Record<string, unknown>> {
  const req = request.parse(input);
  if (req.op === "schema") return cadReferencesSchema();
  const snap = await store.getSnapshot(diagramId);
  if (!snap) throw Error("Open a saved circuit before accessing references.");
  const root = path.join(store.dataDirectory, "cad", "references");
  await fs.mkdir(root, { recursive: true });
  if (req.op === "get") return { key: req.key, ...await readEntry(root, req.key) };
  if (req.op === "search") return search(root, req.query ?? "", req.offset);
  if (req.op === "identify") {
    const component = snap.spec.boards.find(b => b.id === req.componentId);
    if (req.componentId && !component) throw Error("Unknown circuit component.");
    const query = req.query ?? component?.template ?? component?.name;
    if (!query) throw Error("Supply componentId or a search query such as the board SKU.");
    return {
      query, candidates: identify(component?.template, query), library: await search(root, query),
      review: "Exact matches refer to circuit template IDs. Confirm physical markings and hardware revision independently.",
    };
  }
  if (req.op === "apply") {
    const component = snap.spec.boards.find(b => b.id === req.componentId);
    if (!component) throw Error("Unknown circuit component.");
    const item = await readEntry(root, req.key);
    if (item.label.template && component.template && item.label.template !== component.template)
      throw Error("The reference template does not match this circuit component.");
    const { assetId } = item.body;
    if (assetId) {
      const bytes = await fs.readFile(path.join(root, assetId + ".step"));
      if (sha(bytes) !== assetId) throw Error("Reference STEP file changed.");
      const circuit = path.join(store.dataDirectory, "cad", sha(diagramId));
      await fs.mkdir(circuit, { recursive: true });
      await atomicWrite(path.join(circuit, assetId + ".step"), bytes);
    }
    return { ...summarize(req.key, item), patch: { upsert: [{ ...item.body, id: component.id }] },
      review: "Check origin, mounting positions and revision. Try this patch with validate before submitting edit." };
  }
  if (req.op === "verify") {
    const item = await readEntry(root, req.key);
    const difference = item.geometry.bounds.size.map((v, i) => Math.abs(v - req.measuredSize[i]!));
    const anchorChecks = req.measuredAnchors?.map(check => {
      const anchor = item.body.anchors?.find(a => a.id === check.id);
      if (!anchor) throw Error("Unknown measurement anchor: " + check.id);
      const [x, y, z] = check.position;
      const error = Math.hypot(anchor.x - x, anchor.y - y, anchor.z - z);
      return { id: check.id, error, passed: error <= check.tolerance + 1e-6 };
    }) ?? [];
    const passed = difference.every(v => v <= req.tolerance + 1e-6) && anchorChecks.every(a => a.passed);
    const measurement = { ...req, difference, anchorChecks, passed,
      scope: "Outer XYZ envelope and named anchor positions only, using supplied physical measurements." };
    if (!passed) return { measurement, review: "Dimensions outside tolerance. Resolve the discrepancy before use." };
    // Do not promote every feature, hole and connector to 'verified' on an envelope check.
    return { ...await saveEntry(root, { ...item, evidence: { ...item.evidence, measurement } }), measurement };
  }

  const cwd = await fs.mkdtemp(path.join(root, "job-"));
  try {
    if (req.op === "acquire") {
      const catalog = vendorSources[req.vendorId];
      const source = catalog[req.file];
      const bytes = await fetchSource(root, source, req.file === "step" ? ".zip" : ".pdf");
      if (req.file === "drawing") return {
        source, bytes: bytes.length, file: "cad/references/" + source.digest + ".pdf",
        pcb: catalog.pcb, page: 7, review: "Local file relative to the JumperBench data directory.",
      };
      return await vendorStep(root, cwd, bytes);
    }
    if (req.op === "step") {
      const bytes = await readSource(await store.getWorkspace(diagramId), req, true);
      const { assetId, shape } = await prepareStep(root, cwd, bytes);
      const [x, y, z] = shape.bounds.min;
      const [w, d] = shape.bounds.size;
      const body = makeBody(req.label, req.source, {
        assetId, anchors: req.anchors, x: -x - w / 2, y: -y - d / 2, z: -z,
      });
      return saveEntry(root, { label: req.label, body, geometry: shape, evidence: {
        type: "STEP", digest: assetId, alignment: "Centered bounds on XY, bottom at Z=0. Anchor coordinates are in the source STEP frame.",
      } });
    }
    let body: CadBody;
    let evidence: Record<string, unknown>;
    let image;
    if (req.op === "save") {
      body = makeBody(req.label, req.source, { features: req.features, anchors: req.anchors, accuracy: req.accuracy });
      evidence = { type: "parametric", limits: "Measurement status supplied by the caller." };
    } else {
      const bytes = await readSource(await store.getWorkspace(diagramId), req, false);
      const { path: _path, base64: _base64, ...parameters } = req;
      const result = await reconstruct(cwd, parameters, bytes);
      image = await photoImage(cwd);
      const digest = sha(bytes);
      if (req.op === "image") return { ...result, image, digest,
        candidates: await photoCandidates(root, digest, result.visual),
        review: "Visual similarity is a hint only. Read the visible markings and run identify with the model or SKU." };
      const { features, anchors, ...view } = result;
      body = makeBody(req.label, req.source, { accuracy: "reconstructed",
        features: z.array(cadFeatureSchema).parse(features), anchors: z.array(cadAnchorSchema).parse(anchors) });
      evidence = { type: "calibrated photo", digest, parameters, ...view,
        limits: "Planar silhouette with supplied height. Verify hidden geometry, anchor depths and image scale." };
    }
    const { report } = await runCad(cwd, {
      action: "validate", board: defaultLayout("").board, bodies: [body], assets: {},
    });
    const records = z.array(z.object({ id: text }).passthrough()).parse(report.bodies);
    const shape = geometry.parse(records.find(b => b.id === body.id));
    const item = await saveEntry(root, { label: req.label, body, geometry: shape, evidence });
    return { ...item, ...(image && { image }) };
  } finally { await fs.rm(cwd, { recursive: true, force: true, maxRetries: 3 }); }
}
