import { z } from "zod";
import {
  cadBodySchema, cadCaseSchema, cadLayoutSchema, cadProbeSchema, type CadDesign,
} from "@jumperbench/core";
import { cadRequest, type CadAssemblyService, type CadReferenceGuide, type CadSnapshot } from "./cadAssembly.js";
import type { CadFile } from "./cadWorker.js";
import type { Review } from "./cadWorkflow.js";

const topics = ["layout", "modeling", "enclosure", "probes", "references", "printing", "stress", "patch", "design"] as const;
export const cadToolRequest = cadRequest.extend({
  detail: z.enum(["summary", "full", "validation", "files"]).optional(),
  topic: z.enum(topics).optional(),
});
type Request = z.infer<typeof cadToolRequest>;
type Data = Record<string, unknown>;

// Project at the MCP boundary. The service, archives and live HTTP viewer keep
// the original payload. No approximations are written back to the design.
function schema(guide: CadReferenceGuide, topic: Request["topic"]) {
  const { coordinates, editing, references, limitations, example, library, profile, profiles,
    corrections, printer, workflow, load, stress, patch, design } = guide;
  switch (topic) {
    case "layout": return { coordinates, editing, layout: z.toJSONSchema(cadLayoutSchema) };
    case "modeling": return { coordinates, references, example, body: z.toJSONSchema(cadBodySchema) };
    case "enclosure": return { coordinates, enclosure: z.toJSONSchema(cadCaseSchema) };
    case "probes": return { coordinates, probe: z.toJSONSchema(cadProbeSchema) };
    case "references": return { references, library, limitations };
    case "printing": return { profile, profiles, printer, corrections, workflow, limitations };
    case "stress": return { stress, load };
    case "patch": return { editing, patch };
    case "design": return { coordinates, design };
    default: return {
      topics, coordinates, editing, limitations, example,
      reading: "Use inspect with ids to read editable parts, sources and world anchors. Include case-base or case-lid for the complete enclosure. Use detail validation for all saved reports, files for file tokens, full for all fields. To fetch base64 use detail full with mesh or backup.",
      actions: "references manages vendor, measured and photo references. importStep takes a workspace path or base64. importStl takes closed STL base64. stress screens static loads. workflow publishes geometry and manufacturing checks. Use inspect after a circuit change and validate before export.",
    };
  }
}

interface BodyReport { id: string; bounds: { size: number[] } }
type Geometry = Data & { bodies: BodyReport[] };

// Keep every diagnostic and probe outcome, including thresholds and obstructions.
// Per-solid measurements remain available with ids or the full report.
function checks(geometry?: Data, ids?: Set<string>) {
  if (!geometry) return undefined;
  const { bodies, ...result } = geometry as Geometry;
  return { ...result, bodyCount: bodies.length, bodies: ids && bodies.filter(b => ids.has(b.id)) };
}

function manufacturing(report?: Data) {
  if (!report) return undefined;
  const { profile: _profile, parts, ...summary } = report;
  return {
    ...summary,
    parts: (parts as Data[]).map(({ id, orientation, recommendedOrientation, fits, size, predictedSize, layers,
      detachedLayers, narrowLayers, emptyLayers, printableSection, supportPaths }) => ({
      id, orientation, recommendedOrientation, fits, size, predictedSize, layers,
      detachedLayers, narrowLayers, emptyLayers, printableSection, supportPaths,
    })),
  };
}

function review(value?: Review) {
  if (!value) return undefined;
  const { status, reasons, printer, changes, minWall, clearance, bundle } = value;
  return { status, reasons, printer, changes, minWall, clearance, bundle,
    manufacturing: manufacturing(value.manufacturing) };
}

function files(snapshot: CadSnapshot, ids?: Set<string>) {
  const select = (list?: CadFile[]) => list?.filter(f => !ids || ids.has(f.id));
  return { exports: select(snapshot.exports), meshes: select(snapshot.preview?.meshes),
    images: select(snapshot.review?.images), bundle: snapshot.review?.bundle };
}

function dependents(design: CadDesign, selected: Set<string>) {
  const ids = new Set(selected);
  // Handle multiple levels, even when the child appears first in the file.
  let previous = -1;
  while (previous !== ids.size) {
    previous = ids.size;
    for (const b of design.bodies) if (b.attachedTo && ids.has(b.attachedTo)) ids.add(b.id);
  }
  const openings = design.enclosure?.openings.filter(f => f.attachedTo && ids.has(f.attachedTo));
  const probes = design.probes?.filter(p =>
    [p.attachedTo, p.movingId, p.reachId, ...(p.ignore ?? [])].some(id => id && ids.has(id)));
  return { ids, openings, probes };
}

const different = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

function changes(previous: CadDesign, snapshot: CadSnapshot) {
  const { design, components } = snapshot;
  const edits = design.layout.edits, oldEdits = previous.layout.edits;
  const before = new Map(previous.bodies.map(b => [b.id, b]));
  const after = new Map(design.bodies.map(b => [b.id, b]));
  const keys = new Set([...Object.keys(edits), ...Object.keys(oldEdits), ...before.keys(), ...after.keys()]);
  const changed = new Set([...keys].filter(id => different(before.get(id), after.get(id)) ||
    different(oldEdits[id], edits[id])));
  const boardChanged = different(design.layout.board, previous.layout.board);
  const enclosureChanged = different(design.enclosure, previous.enclosure);
  const probesChanged = different(design.probes, previous.probes);
  if (!changed.size && !boardChanged && !enclosureChanged && !probesChanged) return undefined;

  const { ids, openings, probes } = dependents(design, changed);
  return {
    board: boardChanged ? design.layout.board : undefined,
    enclosureChanged, probesChanged,
    changedIds: [...changed],
    removedBodies: [...before.keys()].filter(id => !after.has(id)),
    excluded: [...changed].filter(id => edits[id]?.excluded),
    components: components?.filter(b => ids.has(b.id)),
    openings, probes,
    ...(boardChanged && { inspectAgain: "Board dimensions can affect all placements. Inspect the assembly again." }),
  };
}

function inspection(snapshot: CadSnapshot, selection?: Set<string>) {
  const { design, components, preview } = snapshot;
  const { layout, bodies, enclosure } = design;
  const bounds = new Map((preview?.report as Geometry | undefined)?.bodies.map(b => [b.id, b.bounds.size]));
  const excluded = Object.keys(layout.edits).filter(id => layout.edits[id]?.excluded);
  if (!selection) {
    const byId = new Map(bodies.map(b => [b.id, b]));
    return {
      board: layout.board, excluded,
      components: components?.map(({ id, label, role, x, y, z, angle, accuracy, worldAnchors, envelope }) => ({
        id, label, role, x, y, z, angle, accuracy, envelope, boundsSize: bounds.get(id),
        attachedTo: byId.get(id)?.attachedTo, anchor: byId.get(id)?.anchor,
        anchors: worldAnchors.length ? worldAnchors.map(a => a.id) : undefined,
      })),
      unresolvedBodies: snapshot.resolutionError ? bodies.map(b => b.id) : undefined,
      enclosure: enclosure && { wall: enclosure.wall, floor: enclosure.floor, lid: enclosure.lid,
        cornerRadius: enclosure.cornerRadius, posts: enclosure.posts.length,
        openings: enclosure.openings.length, retention: enclosure.retention?.length, lip: enclosure.lip },
      probeIds: design.probes?.map(p => p.id),
      readMore: "inspect with ids for geometry, sources and anchors, case-base for enclosure. detail full for complete design, validation for reports, files for tokens.",
    };
  }

  const { ids, openings, probes } = dependents(design, selection);
  const includeCase = ids.has("case-base") || ids.has("case-lid");
  const available = new Set(["perfboard", ...excluded, ...bodies.map(b => b.id),
    ...(components ?? []).map(c => c.id), ...(enclosure ? ["case-base", "case-lid"] : [])]);
  return {
    missingIds: [...selection].filter(id => !available.has(id)),
    board: layout.board, components: components?.filter(b => ids.has(b.id)),
    edits: Object.fromEntries(Object.entries(layout.edits).filter(([id]) => ids.has(id))),
    bodies: bodies.filter(b => ids.has(b.id)), enclosure: includeCase ? enclosure : undefined,
    openings: includeCase ? undefined : openings, probes: includeCase ? design.probes : probes,
    bounds: (preview?.report as Geometry | undefined)?.bodies.filter(b => ids.has(b.id)),
  };
}

function summarize(snapshot: CadSnapshot, req: Request, previous?: CadDesign) {
  const { design, components, preview, exports, review: saved, ...status } = snapshot;
  const ids = req.ids && new Set(req.ids);
  if (req.detail === "files") return { ...status, ...files(snapshot, ids) };
  if (req.detail === "validation") return { ...status, report: preview?.report, review: saved };
  const report = checks(preview?.report);
  const base = { ...status, units: "mm", report, review: review(saved), needsValidation: !report };
  if (req.action === "inspect") return { ...base, ...inspection(snapshot, ids) };
  return {
    ...base, changes: previous && changes(previous, snapshot),
    invalidated: !preview ? ["preview", "review", "exports"] : undefined,
    meshes: preview?.meshes.length, exports: exports?.map(f => f.file),
  };
}

export async function cadToolResult(service: CadAssemblyService, request: Request): Promise<Data> {
  const { topic, detail, ...req } = request;
  const { action, ids } = req;
  if (topic && (action !== "schema" || detail === "full"))
    throw Error("Use topic only with schema and omit detail full.");
  if ((detail === "files" || detail === "validation") && action !== "inspect")
    throw Error("Use files or validation detail with inspect.");
  if (action === "inspect" && ids && (detail === "full" || detail === "validation"))
    throw Error("For selected parts use inspect with ids and omit detail.");
  let previous: CadDesign | undefined;
  const result = await service.request(req, design => { previous = design; });
  if (detail === "full") return result;
  switch (action) {
    case "schema": return schema(result as CadReferenceGuide, topic);
    case "inspect": case "edit": case "saveLayout": case "undo": case "redo":
    case "restore": case "preview": case "workflow":
      return summarize(result as CadSnapshot, request, previous);
    case "export": case "validate":
      return { ...result, report: checks(result.report as Data, ids && new Set(ids)) };
    case "slice": {
      const { image, geometry, manufacturing: print, independent, ...rest } = result;
      return { ...rest, geometry: checks(geometry as Data), manufacturing: manufacturing(print as Data),
        layerImageAvailable: !!image, readMore: "Repeat with detail full for layer image and complete reports." };
    }
    case "backup": case "mesh": {
      const { base64, ...file } = result;
      return { ...file, bytes: Buffer.byteLength(base64 as string, "base64"), readMore: "Repeat with detail full to transfer base64." };
    }
    default: return result;
  }
}
