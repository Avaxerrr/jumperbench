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

export const cadFeatureSchema = z.strictObject({
  op: z.enum(["add", "cut", "intersect"]),
  shape: z.enum(["box", "cylinder", "polygon", "loft", "revolve"]),
  ...offset, ...attachment,
  axis: z.enum(["x", "y", "z"]).optional(),
  width: length.optional(), depth: length.optional(), height: length.optional(), radius: length.optional(),
  points: profile.optional().describe("Closed profile, omit the closing vertex. XY for polygon/loft, radius and Z for a full revolution."),
  topPoints: profile.optional().describe("Loft end profile in XY at local Z=height."),
  fillet: trim.optional(), chamfer: trim.optional(),
}).superRefine((f, ctx) => {
  const invalid = (message: string) => ctx.addIssue({ code: "custom", message });
  if (f.anchor && !f.attachedTo) invalid("An anchor requires attachedTo.");
  if (f.fillet && f.chamfer) invalid("Choose either fillet or chamfer.");
  if (f.shape !== "loft" && f.topPoints) invalid("Only loft accepts topPoints.");
  if (f.shape !== "revolve" && !f.height) invalid("A positive height is required.");
  if ((f.shape === "loft" || f.shape === "revolve") && (f.fillet !== undefined || f.chamfer !== undefined))
    invalid("Loft and revolve do not accept fillet or chamfer.");
  const bevel = f.fillet || f.chamfer || 0;
  if (f.shape === "box") {
    if (!f.width || !f.depth || f.radius || f.points) invalid("Box requires width and depth, without radius or points.");
    else if (2 * bevel >= Math.min(f.width, f.depth)) invalid("Corner treatment is too large for this box.");
  } else if (f.shape === "cylinder") {
    if (!f.radius || f.width || f.depth || f.points) invalid("Cylinder requires radius, without width, depth or points.");
    else if (f.height && bevel >= Math.min(f.radius, f.height / 2)) invalid("Rim treatment is too large for this cylinder.");
  } else if (!f.points || f.width || f.depth || f.radius) {
    invalid("Profiles require points, without width, depth or radius.");
  } else if (f.shape === "loft" && !f.topPoints) {
    invalid("Loft requires topPoints.");
  } else if (f.shape === "revolve") {
    if (f.height !== undefined) invalid("Revolve gets its height from point coordinates.");
    if (f.points.some(([r]) => r < 0)) invalid("Revolve point radii must be nonnegative.");
  }
});
export type CadFeature = z.infer<typeof cadFeatureSchema>;

export const cadBodySchema = z.strictObject({
  id: objectId, label: z.string().trim().min(1).max(256), role: z.enum(["reference", "printable"]),
  ...cadPoseShape, ...attachment, ...cadReferenceShape, accuracy: cadAccuracySchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  assetId: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  features: z.array(cadFeatureSchema).max(128),
}).refine(hasCadEvidence, evidenceMessage)
  .refine(b => b.assetId || b.features[0]?.op === "add", "Start with an add feature or an imported asset.")
  .refine(b => b.features.every(f => !f.attachedTo), "Attach the body, not individual features. Only case openings can follow another body.")
  .refine(b => !b.anchor || b.attachedTo, "An anchor requires attachedTo.");
export type CadBody = z.infer<typeof cadBodySchema>;

export const cadCaseSchema = z.strictObject({
  wall: length, floor: length, lid: length, cornerRadius: trim,
  posts: z.array(z.strictObject({
    x: cadCoordinate, y: cadCoordinate, radius: length, holeRadius: trim,
  }).refine(p => p.holeRadius < p.radius, "Post hole must be smaller than its outer radius.")).max(64),
  openings: z.array(cadFeatureSchema.refine(f => f.op === "cut", "An opening must be a cut.")).max(128),
});
export type CadCase = z.infer<typeof cadCaseSchema>;

export const cadDesignSchema = z.strictObject({
  layout: cadLayoutSchema, bodies: z.array(cadBodySchema).max(128), enclosure: cadCaseSchema.optional(),
}).superRefine(({ bodies, layout: { board }, enclosure }, ctx) => {
  if (new Set(bodies.map(b => b.id)).size !== bodies.length)
    ctx.addIssue({ code: "custom", path: ["bodies"], message: "CAD body IDs must be unique." });
  if (!enclosure) return;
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
  if ((model === "capacitor" || model === "led") && width === depth)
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
  const { layout, bodies, enclosure } = cadDesignSchema.parse(design);
  const parts = placeParts(computed, layout);
  const components = new Map(parts.map(p => [p.id, p]));
  const explicit = new Map(bodies.map(b => [b.id, b]));
  const resolved = new Map<string, CadResolvedBody>();
  const visiting = new Set<string>();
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
  return assembled;
}
