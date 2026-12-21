import fs from "node:fs/promises";
import { z } from "zod";
import {
  cadDesignSchema, resolveCadAssembly, type CadAssembly, type CadDesign, type CadFeature,
  type ComputedDiagram,
} from "@jumperbench/core";
import { artifactPath, atomicWrite, runCad, sha, type CadFile } from "./cadWorker.js";
import { packageCad } from "./cadTransfer.js";

type Report = Record<string, unknown>;
type Issue = { severity: string; code: string; ids: string[]; message: string };
type Bounds = { min: number[]; max: number[]; size: number[] };
type RecordBody = { id: string; role: string; volume: number; bounds: Bounds };
type Geometry = Report & { bodies: RecordBody[]; valid: boolean; issues: Issue[];
  probes?: { id: string; clear: boolean; obstructions: { id: string }[] }[] };
const axis = z.enum(["+x", "-x", "+y", "-y", "+z", "-z"]);
const dimension = z.number().min(10).max(2000);
export const printerSchema = z.strictObject({
  preset: z.enum(["pla","petg","abs"]), engine: z.enum(["auto","builtin","prusa"]),
  orientation: z.union([axis, z.literal("auto")]), bed: z.tuple([dimension, dimension, dimension]),
  nozzle: z.number().min(0.1).max(2), layerHeight: z.number().min(0.03).max(1),
  filamentDiameter: z.number().min(1).max(4), density: z.number().min(0.1).max(10),
  shrinkage: z.number().min(0).max(10), tolerance: z.number().min(0).max(10),
  infill: z.number().min(0).max(100), speed: z.number().min(1).max(500),
  overhangAngle: z.number().min(0).max(89), supports: z.boolean(), perimeters: z.int().min(1).max(20),
}).partial().refine(p => (p.layerHeight ?? 0.2) <= (p.nozzle ?? 0.4) * 0.8, "Layer height exceeds 80% of nozzle diameter.");
export const loadSchema = z.strictObject({
  fixed: axis, loaded: axis, youngMPa: z.number().min(0.001).max(1000000),
  poisson: z.number().min(-0.95).max(0.49), meshMm: z.number().min(0.1).max(1000),
  forceN: z.tuple([z.number(), z.number(), z.number()]).refine(f => f.some(Boolean) && Math.hypot(...f) <= 1e7),
});
const pos = z.number().min(-500).max(500);
const size = z.number().min(0.1).max(500);
export const correctionsSchema = z.strictObject({
  // No geometry is changed implicitly. Permit only named transformations.
  fitCase: z.boolean().optional(), thicken: z.boolean().optional(),
  openAccess: z.boolean().optional(), maxPasses: z.int().min(1).max(3).optional(),
  vents: z.strictObject({ x: pos, y: pos, width: size, length: size, count: z.int().min(1).max(64), spacing: size })
    .refine(v => v.spacing > v.width && v.length > v.width, "Vent slots must be separated and longer than wide.").optional(),
});
export type CadRun = {
  ids?: string[]; profile?: z.infer<typeof printerSchema>; layer?: number;
  minWall?: number; clearance?: number; corrections?: z.infer<typeof correctionsSchema>;
};
export interface Review {
  status: "blocked" | "review" | "checked";
  changes: string[]; reasons: string[]; minWall: number; clearance: number;
  manufacturing?: Report; images: CadFile[]; independent?: Report; bundle?: CadFile;
}

function changesFor(design: CadDesign, geometry: Geometry, opts: CadRun, changes: string[]) {
  const candidate = structuredClone(design);
  const enclosure = candidate.enclosure;
  const tune = opts.corrections;
  if (!enclosure || !tune) return candidate;
  const wall = opts.minWall ?? 1, gap = opts.clearance ?? 0.4;
  const b = candidate.layout.board;
  if (tune.thicken) {
    for (const field of ["floor", "wall", "lid"] as const) if (enclosure[field] < wall) {
      changes.push("Increase " + field + " to " + wall + " mm.");
      enclosure[field] = wall;
    }
    if (enclosure.lip && enclosure.lip.width < wall) {
      enclosure.lip.width = wall;
      changes.push("Thicken locating lip to " + wall + " mm.");
    }
    for (const post of [...enclosure.posts, ...(enclosure.retention ?? [])]) if (post.radius < post.holeRadius + wall) {
      post.radius = post.holeRadius + wall;
      changes.push("Increase boss radius at " + post.x + ", " + post.y + " to " + post.radius + " mm.");
    }
  }
  if (tune.fitCase) {
    const objects = geometry.bodies.filter(p => p.role === "reference");
    const extent = (index: number) => Math.max(...objects.flatMap(({ bounds }) =>
      [Math.abs(bounds.min[index]!), Math.abs(bounds.max[index]!)]));
    const target = {
      caseWidth: 2 * (extent(0) + gap), caseDepth: 2 * (extent(1) + gap),
      caseHeight: b.standoff + b.thickness + Math.max(...objects.map(p => p.bounds.max[2]!)) + gap,
    };
    for (const key of ["caseWidth","caseDepth","caseHeight"] as const) {
      const mm = Math.ceil(target[key] * 100) / 100;
      if (mm > b[key]) { b[key] = mm; changes.push("Increase " + key + " to " + mm + " mm."); }
    }
  }
  if (tune.openAccess) for (const test of geometry.probes ?? []) {
    const probe = candidate.probes?.find(p => p.id === test.id);
    if (!probe || probe.movingId || test.clear ||
        !test.obstructions.some(x => x.id === "case-base" || x.id === "case-lid")) continue;
    const ease = (probe.clearance ?? gap) + 0.05;
    const start = Math.min(probe.distance, 0);
    const angle = (probe.angle ?? 0) * Math.PI / 180;
    const dx = probe.axis === "x" ? Math.cos(angle) : probe.axis === "y" ? Math.sin(angle) : 0;
    const dy = probe.axis === "x" ? -Math.sin(angle) : probe.axis === "y" ? Math.cos(angle) : 0;
    const cut: CadFeature = {
      op: "cut", attachedTo: probe.attachedTo, anchor: probe.anchor, axis: probe.axis, angle: probe.angle,
      x: (probe.x ?? 0) + start * dx, y: (probe.y ?? 0) + start * dy,
      z: (probe.z ?? 0) + ((probe.axis ?? "z") === "z" ? start : 0), height: Math.abs(probe.distance),
      ...(probe.radius ? { shape: "cylinder", radius: probe.radius + ease }
        : { shape: "box", width: probe.width! + 2 * ease, depth: probe.depth! + 2 * ease }),
    };
    enclosure.openings.push(cut);
    changes.push("Cut an access opening for " + probe.id + ".");
  }
  return cadDesignSchema.parse(candidate);
}

function withVents(design: CadDesign, opts: CadRun, changes: string[]) {
  const v = opts.corrections?.vents;
  if (!v) return design;
  const candidate = structuredClone(design);
  if (!candidate.enclosure) throw Error("Add an enclosure before requesting vents.");
  const b = candidate.layout.board;
  const z = b.caseHeight - b.standoff - b.thickness;
  if (Math.abs(v.x) + ((v.count - 1) * v.spacing + v.width) / 2 >= b.caseWidth / 2 ||
      Math.abs(v.y) + v.length / 2 >= b.caseDepth / 2) throw Error("Vent bank must fit within the lid.");
  for (let i = 0; i < v.count; i++) {
    const slot = { shape: "box" as const, op: "cut" as const, width: v.width, depth: v.length,
      height: candidate.enclosure.lid + 1, x: v.x + (i - (v.count - 1) / 2) * v.spacing, y: v.y, z: z - 0.5, fillet: 0.45 * v.width };
    if (!candidate.enclosure.openings.some(f => Object.entries(slot).every(([k, n]) => f[k as keyof CadFeature] === n)))
      candidate.enclosure.openings.push(slot);
  }
  changes.push("Apply " + v.count + " lid vent slots.");
  return cadDesignSchema.parse(candidate);
}

async function checkMeshes(root: string, files: CadFile[], geometry: Geometry, opts: CadRun) {
  const parts = files.filter(f => f.file.endsWith(".stl")).map(f => ({ id: f.id, path: artifactPath(root, f) }));
  if (!parts.length) throw Error("No eligible parts to slice. Inspect geometry errors and printable roles.");
  const audit = (await runCad(root, { action: "audit", parts }, "engineering")).report;
  for (const p of audit.parts as {id: string; volume: number; size: number[]}[]) {
    const body = geometry.bodies.find(b => b.id === p.id)!;
    if (Math.abs(body.volume - p.volume) > Math.max(0.05, body.volume * 0.02) ||
        p.size.some((n,i) => Math.abs(n - body.bounds.size[i]!) > Math.max(0.1, n * 0.005)))
      throw Error("Independent STL size or volume check failed for " + p.id);
  }
  const result = await runCad(root, { parts, profile: opts.profile ?? {}, layer: opts.layer }, "manufacturing");
  return { ...result, independent: audit };
}

export async function sliceCad(root: string, request: CadAssembly & { assets: Record<string,string> }, opts: CadRun) {
  const result = await runCad(root, { ...request, action: "export", formats: ["stl"], ids: opts.ids,
    minWall: opts.minWall, clearance: opts.clearance });
  const geometry = result.report as Geometry;
  if (!result.files.length) return { geometry, valid: false, reason: "Geometry errors blocked slicing." };
  const { report, independent, files } = await checkMeshes(root, result.files, geometry, opts);
  const data = files[0] ? await fs.readFile(artifactPath(root, files[0])) : undefined;
  return { geometry, manufacturing: report, independent, valid: geometry.valid && report.valid === true,
    ...(data && { image: { mimeType: "image/png", data: data.toString("base64") } }) };
}

export async function reviewCad(root: string, diagram: ComputedDiagram, initial: CadDesign,
  assets: Record<string, string>, opts: CadRun) {
  const minWall = opts.minWall ?? 1, clearance = opts.clearance ?? 0.4;
  const changes: string[] = [], reasons: string[] = [];
  const assemble = (value: CadDesign) => ({ ...resolveCadAssembly(diagram, value), assets });
  const validate = async (value: CadDesign) => (await runCad(root, { ...assemble(value), action: "validate",
    minWall, clearance })).report as Geometry;
  let design = initial;
  if (opts.corrections) {
    let report = await validate(design);
    for (let i = 0; i < (opts.corrections.maxPasses ?? 2); i++) {
      const proposals: string[] = [];
      const next = changesFor(design, report, opts, proposals);
      if (!proposals.length) break;
      const after = await validate(next);
      const errors = (value: Geometry) => value.issues.filter(x => x.severity === "error")
        .map(x => JSON.stringify([x.code, x.ids]));
      const before = errors(report), remaining = errors(after);
      if (remaining.some(e => !before.includes(e)) || (i && remaining.length >= before.length)) {
        reasons.push("Rejected a correction that introduced an error or made no progress.");
        break;
      }
      design = next;
      changes.push(...proposals);
      report = after;
      if (!remaining.length) break;
    }
    design = withVents(design, opts, changes);
  }
  const input = { ...assemble(design), minWall, clearance };
  const model = await runCad(root, { ...input, action: "preview" });
  const geometry = model.report as Geometry;
  const preview = { report: geometry, meshes: model.files };
  const errors = geometry.issues.filter(i => i.severity === "error");
  if (errors.length) reasons.push(errors.length + " unresolved geometry or access errors.");
  if (geometry.issues.some(i => i.severity === "warning")) reasons.push("Review geometry warnings and evidence.");
  if (design.enclosure && !design.enclosure.retention?.length)
    reasons.push("No lid fasteners specified. Confirm closure and assembly.");
  if (design.enclosure && !design.probes?.length) reasons.push("No functional checks specified for the case.");
  const review: Review = { status: "blocked", reasons, changes, minWall, clearance, images: [] };
  const printables = geometry.bodies.filter(b => b.role === "printable").map(b => b.id);
  const ids = opts.ids ?? printables;
  if (ids.some(id => !printables.includes(id))) throw Error("Select printable body IDs for the manufacturing review.");
  if (!ids.length) reasons.push("No printable bodies.");
  const output = { review, preview, design, exports: [] as CadFile[] };
  if (input.bodies.length || input.enclosure) {
    const painted = await runCad(root, { ...input, action: "render", view: "iso" });
    if (painted.image) {
      const bytes = Buffer.from(painted.image.data, "base64");
      const file = { id: "assembly", file: "assembly.png", token: sha(bytes) };
      await atomicWrite(artifactPath(root, file), bytes);
      review.images.push(file);
    }
  }
  if (!ids.length || errors.some(item => item.ids.some(id => ids.includes(id)))) return output;
  const solids = await runCad(root, { ...input, action: "export", ids, formats: ["stl","step","3mf"] });
  if (!solids.files.length) { reasons.push("Solid export blocked."); return output; }
  const sliced = await checkMeshes(root, solids.files, geometry, opts);
  review.independent = sliced.independent;
  review.manufacturing = sliced.report;
  review.images.push(...sliced.files);
  const issues = sliced.report.issues as Issue[];
  if (issues.some(i => i.severity === "warning")) reasons.push("Review slicer warnings.");
  if (!sliced.report.valid) reasons.push("Slicing checks failed.");
  if (sliced.report.engine !== "prusa") reasons.push("Only geometric layers were checked. Run PrusaSlicer for toolpaths.");
  if (!errors.length && sliced.report.valid) review.status = reasons.length ? "review" : "checked";
  output.exports = solids.files;
  review.bundle = await packageCad(root, [...solids.files, ...review.images], design, { geometry, review });
  return output;
}
