import type { CadAnchor, CadDesign, Layout, PrinterCommand, PrinterReply, PrinterSettings } from "@jumperbench/core";
import { Mesh, MeshStandardMaterial } from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";

export interface CadFile { id: string; token: string }
export interface CadReview {
  status: "checked" | "blocked" | "review";
  changes: string[];
  reasons: string[];
  images: (CadFile & { file: string })[];
  bundle?: CadFile & { file: string };
  minWall: number;
  clearance: number;
  printer?: { id?: string; name: string };
  settings?: PrinterSettings;
  manufacturing?: {
    profile: PrinterSettings;
    totals: { materialGrams: number; timeMinutes: number };
    parts: { id: string; size: number[]; predictedSize: number[]; fits: boolean; engine: string; orientation: string; layerZ: number;
      layers: number; layer: number; timeMinutes: number; materialGrams: number; turn90?: boolean }[];
    issues: { code: string; message: string; ids: string[]; severity: string }[];
  };
}
export interface CadReport {
  probes?: {id: string; kind: string; clear: boolean; closestGap?: number; reachGap?: number}[];
  bodies?: { id: string; role: string; bounds: { size: number[] }; volume: number; solids: number }[];
  issues?: { severity: string; ids: string[]; code: string; message: string }[];
  valid?: boolean;
}
export interface CadPoll { revision: number; diagramRevision: number; stale: boolean; hasPreview: boolean }
export interface CadSnapshot extends Omit<CadPoll, "hasPreview"> {
  design: CadDesign;
  review?: CadReview;
  resolutionError?: string;
  components?: { id: string; label: string; x: number; y: number; z: number; angle: number;
    accuracy: string; source?: string; worldAnchors?: CadAnchor[]; envelope?: unknown }[];
  preview?: { meshes: CadFile[]; report: CadReport };
  exports?: (CadFile & { file: string })[];
}
export type CadRequest =
  | { action: "inspect" | "poll" }
  | { action: "profiles"; printer: PrinterCommand }
  | { action: "workflow"; expectedRevision: number; profile?: PrinterSettings; profileId?: string; profileVersion?: number; layer?: number;
      minWall: number; clearance: number }
  | { action: "backup" }
  | { action: "restore"; expectedRevision: number; base64: string }
  | { action: "preview"; expectedRevision: number }
  | { action: "saveLayout"; expectedRevision: number; layout: Layout }
  | { action: "mesh"; token: string };
export type CadTransport = <R extends CadRequest>(diagramId: string, request: R) =>
  Promise<R extends { action: "profiles" } ? PrinterReply : R extends { action: "mesh" | "backup" } ? { base64: string } : R extends { action: "poll" } ? CadPoll : CadSnapshot>;

export interface CadItem {
  id: string; name: string; reference: boolean; color: string;
  accuracy?: string; source?: string; attachedTo?: string; envelope: boolean;
}
export interface CadMesh extends CadItem { geometry: Mesh["geometry"] }
export interface CadScene {
  meshes: CadMesh[]; illustrated: boolean; hidden: ReadonlySet<string>; selected: string | null;
}

export function decodeFile(base64: string) {
  const binary = atob(base64);
  const data = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
  return data;
}

export function readStl(bytes: Uint8Array<ArrayBuffer>) {
  // Only the worker's binary STL preview format is supported.
  if (bytes.length < 134 || 84 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true) * 50 !== bytes.length)
    throw Error("Invalid CAD mesh. Rebuild the preview.");
  const geometry = new STLLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  // The CAD worker supplies world coordinates in mm with +Z up and +Y back.
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  if (![...bounds.min, ...bounds.max].every(Number.isFinite)) {
    geometry.dispose();
    throw Error("CAD mesh contains invalid coordinates.");
  }
  return geometry;
}

export function cadModel(item: CadMesh) {
  const material = new MeshStandardMaterial({ color: item.color, roughness: 0.56, metalness: 0.07 });
  const model = new Mesh(item.geometry, material);
  model.name = item.name;
  model.userData.partId = item.id;
  model.castShadow = model.receiveShadow = true;
  return model;
}
