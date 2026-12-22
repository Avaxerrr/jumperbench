import { z } from "zod";
import {
  capacity, limits, models, placeParts,
  type BoardSettings, type Model, type Part,
} from "./assemblyLayout.js";
import {
  cadAccuracySchema, cadAnchorId, cadAngle, cadCoordinate, cadPoseShape, cadReferenceShape,
  evidenceMessage, hasCadEvidence, type CadAnchor,
} from "./cadReference.js";
import type { ComputedDiagram } from "./router.js";

function boardValue(key: keyof BoardSettings) {
  const [min, max] = limits[key];
  const value = key === "rows" || key === "columns" ? z.int() : z.number();
  return value.min(min).max(max);
}

export const cadBoardSchema = z.strictObject({
  width: boardValue("width"), depth: boardValue("depth"), thickness: boardValue("thickness"),
  columns: boardValue("columns"), rows: boardValue("rows"), pitch: boardValue("pitch"),
  caseWidth: boardValue("caseWidth"), caseDepth: boardValue("caseDepth"), caseHeight: boardValue("caseHeight"),
  standoff: boardValue("standoff"),
}).refine(b => b.columns <= capacity(b.width, b.pitch) && b.rows <= capacity(b.depth, b.pitch),
  "Hole grid exceeds the board size at this pitch.");

const componentSize = z.number().min(0.1).max(500);
const componentOffset = z.number().min(-500).max(500);
const objectId = z.string().min(1).max(256);
export const cadPlacementSchema = z.strictObject({
  model: z.enum(Object.keys(models) as [Model, ...Model[]]).optional(),
  width: componentSize.optional(), depth: componentSize.optional(), height: componentSize.optional(),
  lift: z.number().min(0).max(500).optional(), angle: z.int().min(0).max(270).multipleOf(90).optional(),
  x: componentOffset.optional(), y: componentOffset.optional(), excluded: z.boolean().optional(),
  ...cadReferenceShape,
}).refine(hasCadEvidence, evidenceMessage);
export const cadLayoutSchema = z.strictObject({
  board: cadBoardSchema,
  edits: z.record(objectId, cadPlacementSchema),
});

const length = z.number().min(0.01).max(5000);
const trim = z.number().min(0).max(5000);
const attachment = { attachedTo: objectId.optional(), anchor: cadAnchorId.optional() };
const offset = {
  x: cadCoordinate.optional(), y: cadCoordinate.optional(), z: cadCoordinate.optional(), angle: cadAngle.optional(),
};

// OpenCascade closes profiles automatically. Reject empty or degenerate cross
// sections before sending a model to the worker.
const profile = z.array(z.tuple([cadCoordinate, cadCoordinate])).min(3).max(256).refine(points => {
  const twiceArea = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length]!;
    return sum + x * nextY - y * nextX;
  }, 0);
  return Math.abs(twiceArea) >= 1e-8;
}, "Profile must enclose a nonzero area.");

const dimensions = {
  box: ["width", "depth", "height"],
  cylinder: ["radius", "height"],
  polygon: ["points", "height"],
  loft: ["points", "topPoints", "height"],
  revolve: ["points"],
  spline: ["points", "height"],
  sweep: ["radius", "path"],
  shell: ["thickness"],
  thread: ["radius", "pitch", "height"],
  fastener: ["radius", "height", "headRadius", "headHeight"],
  hinge: ["radius", "holeRadius", "height", "width", "thickness"],
  snap: ["width", "depth", "height", "thickness"],
  gear: ["module", "teeth", "height", "holeRadius"],
} as const;
const featureFields = new Set<string>(Object.values(dimensions).flat());

export const cadFeatureSchema = z.strictObject({
  op: z.enum(["add", "cut", "intersect"]),
  shape: z.enum(Object.keys(dimensions) as [keyof typeof dimensions, ...(keyof typeof dimensions)[]])
    .describe("Required dimensions in mm. " + Object.entries(dimensions)
      .map(([name, keys]) => name + " (" + keys.join(", ") + ")").join(", ")
      + ". Shell cuts the top from one existing solid without any pose. Thread uses major radius."),
  ...offset, ...attachment,
  axis: z.enum(["x", "y", "z"]).optional(),
  width: length.optional(), depth: length.optional(), height: length.optional(), radius: length.optional(),
  points: profile.optional().describe("Closed profile, omit the closing vertex. XY for polygon/loft, radius and Z for a full revolution."),
  topPoints: profile.optional().describe("Loft end profile in XY at local Z=height."),
  fillet: trim.optional(), chamfer: trim.optional(),
  path: z.array(z.tuple([cadCoordinate, cadCoordinate, cadCoordinate])).min(2).max(64).optional()
    .describe("Sweep centerline in local XYZ. Straight for two points, smooth interpolating spline otherwise."),
  thickness: length.optional(), pitch: length.optional(), holeRadius: trim.optional(),
  headRadius: length.optional(), headHeight: length.optional(),
  teeth: z.int().min(18).max(80).optional(), module: length.optional(),
}).superRefine((f, ctx) => {
  const invalid = (message: string) => ctx.addIssue({ code: "custom", message });
  if (f.anchor && !f.attachedTo) invalid("An anchor requires attachedTo.");
  if (f.fillet && f.chamfer) invalid("Choose either fillet or chamfer.");
  const required: readonly string[] = dimensions[f.shape];
  const missing = dimensions[f.shape].filter(k => f[k] === undefined);
  if (missing.length) return invalid(f.shape + " requires " + missing.join(", "));
  for (const [key, value] of Object.entries(f)) {
    if (value !== undefined && featureFields.has(key) && !required.includes(key))
      invalid(f.shape + " does not use " + key);
  }
  if (!["box", "cylinder", "polygon"].includes(f.shape) && (f.fillet !== undefined || f.chamfer !== undefined))
    invalid("Only box, cylinder and polygon support edge treatments.");
  const bevel = f.fillet || f.chamfer || 0;
  switch (f.shape) {
    case "box":
      if (2 * bevel >= Math.min(f.width!, f.depth!)) invalid("Corner treatment is too large for this box.");
      break;
    case "cylinder":
      if (bevel >= Math.min(f.radius!, f.height! / 2)) invalid("Rim treatment is too large for this cylinder.");
      break;
    case "revolve":
      if (f.points!.some(([r]) => r < 0)) invalid("Revolve point radii must be nonnegative.");
      break;
    case "shell":
      if (f.op !== "cut" || [f.x, f.y, f.z, f.angle, f.axis, f.attachedTo].some(v => v !== undefined))
        invalid("Shell must cut the current body without a transform.");
      break;
    case "sweep":
      if (f.path!.some((p, i, path) => i && p.every((v, axis) => v === path[i-1]![axis])))
        invalid("A sweep needs distinct adjacent points.");
      break;
    case "thread":
      if (f.pitch! >= f.radius! || f.height! < 2 * f.pitch! || f.height! > 30 * f.pitch!)
        invalid("Use a thread pitch below the major radius and a height of 2–30 pitches.");
      break;
    case "hinge":
      if (!f.holeRadius || f.holeRadius >= f.radius! || f.thickness! >= 2 * f.radius!)
        invalid("Hinge needs a bore and leaf thickness smaller than its barrel diameter.");
      break;
    case "snap":
      if (f.thickness! * 2 >= f.height!) invalid("Snap barb needs more beam height.");
      break;
    case "gear":
      if (f.holeRadius! >= f.module! * (f.teeth! - 2.5) / 2 || f.module! * (f.teeth! + 2) > 5000)
        invalid("Gear bore must fit the root circle and outside diameter must be at most 5000 mm.");
      break;
    case "fastener":
      if (f.headRadius! * Math.cos(Math.PI / 6) <= f.radius!) invalid("Enlarge hex head to cover shaft.");
  }
});
export type CadFeature = z.infer<typeof cadFeatureSchema>;

export const cadBodySchema = z.strictObject({
  id: objectId, label: z.string().trim().min(1).max(256), role: z.enum(["reference", "printable"]),
  binding: z.enum(["component", "standalone"]).optional(),
  ...cadPoseShape, ...attachment, ...cadReferenceShape, accuracy: cadAccuracySchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  assetId: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  features: z.array(cadFeatureSchema).max(128),
}).refine(hasCadEvidence, evidenceMessage)
  .refine(b => !b.binding || (b.role === "reference" && !b.attachedTo),
    "Only references without attachedTo use a component or standalone binding.")
  .refine(b => b.assetId || b.features[0]?.op === "add", "Start with an add feature or an imported asset.")
  .refine(b => b.features.every(f => !f.attachedTo), "Attach the body, not individual features. Only case openings can follow another body.")
  .refine(b => !b.anchor || b.attachedTo, "An anchor requires attachedTo.");
export type CadBody = z.infer<typeof cadBodySchema>;

export const cadCaseSchema = z.strictObject({
  wall: length, floor: length, lid: length, cornerRadius: trim,
  posts: z.array(z.strictObject({
    x: cadCoordinate, y: cadCoordinate, radius: length, holeRadius: trim,
  }).refine(p => p.holeRadius < p.radius, "Post hole must be smaller than its outer radius.")).max(64),
  openings: z.array(cadFeatureSchema.refine(f => f.op === "cut" && f.shape !== "shell", "An opening must be a solid cut.")).max(128),
  lip: z.strictObject({ width: length, height: length, gap: trim }).optional(),
  retention: z.array(z.strictObject({
    x: cadCoordinate, y: cadCoordinate, radius: length, holeRadius: length, clearanceRadius: length,
  }).refine(b => b.holeRadius < b.clearanceRadius && b.clearanceRadius < b.radius,
    "Lid clearance radius must be between the pilot hole and boss radii.")).max(32).optional(),
});
export type CadCase = z.infer<typeof cadCaseSchema>;

export const cadProbeSchema = z.strictObject({
  id: objectId,
  kind: z.enum(["connector", "tool", "sightline", "button", "assembly", "disassembly"]),
  ...offset, ...attachment,
  axis: z.enum(["x", "y", "z"]).optional(),
  distance: cadCoordinate.refine(n => Math.abs(n) >= 0.01, "Use at least 0.01 mm of signed travel.")
    .describe("Signed travel along axis in mm. Choose a circular radius, a rectangular width/depth pair or movingId."),
  width: length.optional(), depth: length.optional(), radius: length.optional(),
  clearance: trim.optional().describe("Minimum distance to bystanders. Defaults to zero and permits touching."),
  ignore: z.array(objectId).max(128).optional(),
  movingId: objectId.optional().describe("Move this assembly solid along distance from its installed position."),
  reachId: objectId.optional().describe("Require the tip or translated solid to reach this body without penetration."),
  reachTolerance: trim.optional(),
}).superRefine((p, ctx) => {
  const invalid = (message: string) => ctx.addIssue({ code: "custom", message });
  if (p.anchor && !p.attachedTo) invalid("An anchor requires attachedTo.");
  if (p.reachTolerance !== undefined && !p.reachId) invalid("Specify reachId for reachTolerance.");
  if (p.reachId && (p.reachId === p.movingId || p.reachId === p.attachedTo || p.ignore?.includes(p.reachId)))
    invalid("Reach target must be separate from the moving body, attachment and ignored bodies.");
  if (p.movingId) {
    if ([p.attachedTo, p.x, p.y, p.z, p.radius, p.width, p.depth].some(v => v !== undefined))
      invalid("Motion starts at movingId's assembly pose. Specify just axis, angle and travel.");
  } else if (p.radius ? (p.width || p.depth) : (!p.width || !p.depth)) {
    invalid("Choose radius, a width/depth pair, or movingId.");
  }
});
export type CadProbe = z.infer<typeof cadProbeSchema>;

export const cadDesignSchema = z.strictObject({
  probes: z.array(cadProbeSchema).max(48).optional(),
  layout: cadLayoutSchema, bodies: z.array(cadBodySchema).max(128), enclosure: cadCaseSchema.optional(),
}).superRefine(({ bodies, layout: { board }, enclosure, probes }, ctx) => {
  if (probes && new Set(probes.map(p => p.id)).size !== probes.length)
    ctx.addIssue({ code: "custom", path: ["probes"], message: "Probe IDs must be unique." });
  if (new Set(bodies.map(b => b.id)).size !== bodies.length)
    ctx.addIssue({ code: "custom", path: ["bodies"], message: "CAD body IDs must be unique." });
  if (!enclosure) return;
  const lip = enclosure.lip;
  if (lip && (lip.height >= board.caseHeight || 2 * (lip.width + lip.gap) >= Math.min(board.caseWidth, board.caseDepth)))
    ctx.addIssue({ code: "custom", path: ["enclosure", "lip"], message: "Lip does not fit inside this case." });
  if (enclosure.posts.length && !board.standoff)
    ctx.addIssue({ code: "custom", path: ["enclosure", "posts"], message: "Posts require space under the board." });
  if (enclosure.cornerRadius >= Math.min(board.caseWidth, board.caseDepth) / 2 + enclosure.wall)
    ctx.addIssue({ code: "custom", path: ["enclosure", "cornerRadius"], message: "Corner radius is too large for this enclosure." });
});
export type CadDesign = z.infer<typeof cadDesignSchema>;
export type CadResolvedBody = CadBody;
export interface CadAssembly {
  board: BoardSettings;
  bodies: CadResolvedBody[];
  enclosure?: CadCase;
  probes?: CadProbe[];
}

type Pose = Pick<CadBody, "x" | "y" | "z" | "angle">;

// The board top is Z=0. Clockwise rotations in the XY plane are negative around +Z.
function compose(parent: Pose, local: Partial<Pose>): Pose {
  const a = parent.angle * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a);
  const x = local.x ?? 0, y = local.y ?? 0;
  const clean = (n: number) => Math.round(n * 1e9) / 1e9;
  return {
    x: clean(parent.x + x * c + y * s), y: clean(parent.y - x * s + y * c),
    z: clean(parent.z + (local.z ?? 0)), angle: ((parent.angle + (local.angle ?? 0)) % 360 + 360) % 360,
  };
}

export function worldCadAnchors(body: CadResolvedBody): CadAnchor[] {
  return (body.anchors ?? []).map(a => ({ ...a, ...compose(body, a) }));
}

function componentEnvelope({ model, width, depth, height }: Part): CadFeature {
  // Non-circular overrides use a box to preserve all three supplied dimensions.
  if ((model === "capacitor" || model === "led" || model === "brushless" || model === "rotary") && width === depth)
    return { op: "add", shape: "cylinder", radius: width / 2, height };
  if ((model === "fuse" || model === "resistor" || model === "diode") && depth === height)
    return { op: "add", shape: "cylinder", radius: height / 2, height: width, axis: "x", x: -width / 2, z: height / 2 };
  return { op: "add", shape: "box", width, depth, height };
}

function componentBody(p: Part): CadResolvedBody {
  return {
    id: p.id, role: "reference", label: p.name, x: p.x, y: p.y, z: p.lift, angle: p.angle,
    accuracy: p.accuracy ?? "estimated", source: p.source, anchors: p.anchors,
    features: [componentEnvelope(p)],
  };
}

const reserved = new Set(["perfboard", "case-base", "case-lid"]);
const customId = /^[A-Za-z0-9_-]{1,80}$/;

/**
 * Resolve all placements before invoking the CAD kernel. The design retains its
 * local poses and constraints so a parent move also moves descendants and cuts.
 */
export function resolveCadAssembly(computed: ComputedDiagram, design: CadDesign): CadAssembly {
  const { layout, bodies, enclosure, probes } = cadDesignSchema.parse(design);
  const parts = placeParts(computed, layout);
  const components = new Map(parts.map(p => [p.id, p]));
  const explicit = new Map(bodies.map(b => [b.id, b]));
  const resolved = new Map<string, CadResolvedBody>();
  const visiting = new Set<string>();
  for (const body of bodies) {
    if (body.binding === "component" && !components.has(body.id))
      throw Error(`Missing circuit component for reference "${body.id}". Restore the component, remove the body, or upsert it with binding "standalone" and a board-relative pose.`);
    if (body.binding === "standalone" && components.has(body.id))
      throw Error(`Standalone reference "${body.id}" conflicts with a circuit component. Rename the reference or explicitly bind it to the component.`);
  }
  for (const p of parts) {
    if (reserved.has(p.id)) throw Error("Circuit component uses reserved CAD ID: " + p.id);
    const body = explicit.get(p.id);
    if (body && (body.role !== "reference" || body.attachedTo))
      throw Error("A circuit component can only be replaced by a reference relative to its placement: " + p.id);
    if (p.excluded) continue;
    const base = componentBody(p);
    resolved.set(p.id, body ? { ...body, ...compose(base, body) } : base);
  }

  function parentPose(id: string, anchor?: string): Pose {
    const parent = resolve(id);
    if (!anchor) return parent;
    const feature = parent.anchors?.find(a => a.id === anchor);
    if (!feature) throw Error("Missing anchor " + anchor + " on " + id);
    return compose(parent, feature);
  }

  function resolve(id: string): CadResolvedBody {
    const cached = resolved.get(id);
    if (cached) return cached;
    if (visiting.has(id)) throw Error("Cyclic CAD attachment at " + id);
    if (components.has(id)) throw Error("Cannot attach to excluded component: " + id);
    const body = explicit.get(id);
    if (!body) throw Error("Missing CAD attachment target: " + id);
    if (reserved.has(id) || !customId.test(id)) throw Error("Invalid or reserved custom CAD ID: " + id);
    visiting.add(id);
    const { attachedTo, anchor, ...local } = body;
    const result = attachedTo ? { ...local, ...compose(parentPose(attachedTo, anchor), local) } : local;
    visiting.delete(id);
    resolved.set(id, result);
    return result;
  }

  for (const b of bodies) if (!components.has(b.id)) resolve(b.id);
  const assembled: CadAssembly = { board: layout.board, bodies: [...resolved.values()] };
  if (enclosure) {
    assembled.enclosure = {
      ...enclosure,
      openings: enclosure.openings.map(({ attachedTo, anchor, ...cut }) =>
        attachedTo ? { ...cut, ...compose(parentPose(attachedTo, anchor), cut) } : cut),
    };
  }
  if (probes) assembled.probes = probes.map(p => {
    for (const target of [...(p.ignore ?? []), ...(p.movingId ? [p.movingId] : []), ...(p.reachId ? [p.reachId] : [])])
      if (!resolved.has(target) && target !== "perfboard" && !(enclosure && reserved.has(target)))
        throw Error("Missing probe target " + target + " in " + p.id);
    return p.attachedTo ? { ...p, ...compose(parentPose(p.attachedTo, p.anchor), p) } : p;
  });
  return assembled;
}
