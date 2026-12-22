import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { zipSync } from "fflate";
import { cadDesignSchema, type CadDesign } from "@jumperbench/core";
import { artifactPath, atomicWrite, runCad, sha, type CadFile } from "./cadWorker.js";

const limit = 32 * 1024 * 1024;
const journal = z.strictObject({
  design: cadDesignSchema, past: z.array(cadDesignSchema).max(10), future: z.array(cadDesignSchema).max(10),
});
type Journal = z.infer<typeof journal>;
const backup = z.strictObject({
  format: z.literal("jumperbench-cad-1"), circuit: z.string(), diagramId: z.string(),
  journal, assets: z.record(z.string().regex(/^[0-9a-f]{64}$/), z.string()),
  digest: z.string().length(64),
});

function requiredAssets(data: Journal) {
  const ids = new Set<string>();
  for (const design of [data.design, ...data.past, ...data.future])
    for (const body of design.bodies) if (body.assetId) ids.add(body.assetId);
  return ids;
}

export async function backupCad(root: string, diagramId: string, state: Journal & { circuit: string }) {
  const data = journal.parse({ design: state.design, past: state.past, future: state.future });
  const assets: Record<string, string> = {};
  let size = 0;
  for (const id of requiredAssets(data)) {
    const bytes = await fs.readFile(path.join(root, id + ".step"));
    if (sha(bytes) !== id) throw Error("An imported asset has changed. Reimport it before backup.");
    size += bytes.length;
    if (size > limit) throw Error("CAD backup exceeds the portable file limit.");
    assets[id] = bytes.toString("base64");
  }
  const body = { format: "jumperbench-cad-1", circuit: state.circuit, diagramId, journal: data, assets };
  const bytes = Buffer.from(JSON.stringify({ ...body, digest: sha(JSON.stringify(body)) }));
  if (bytes.length > limit) throw Error("CAD backup exceeds 32 MiB. Copy the complete data directory instead.");
  return { base64: bytes.toString("base64"), file: "JumperBench-assembly.jbcad", bytes: bytes.length };
}

export async function readCadBackup(root: string, base64?: string) {
  if (!base64) throw Error("Supply the base64 contents of a .jbcad backup.");
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > limit) throw Error("CAD backup exceeds 32 MiB.");
  const { digest, ...body } = backup.parse(JSON.parse(bytes.toString("utf8")));
  if (sha(JSON.stringify(body)) !== digest) throw Error("CAD archive integrity check failed.");
  const required = requiredAssets(body.journal);
  if (required.size !== Object.keys(body.assets).length) throw Error("Unexpected CAD asset inventory.");
  for (const id of required) {
    const contents = Buffer.from(body.assets[id] ?? "", "base64");
    if (sha(contents) !== id || !contents.subarray(0, 256).toString("ascii").includes("ISO-10303-21"))
      throw Error("Missing or invalid STEP asset in archive.");
  }
  await fs.mkdir(root, { recursive: true });
  for (const id of required) await atomicWrite(path.join(root, id + ".step"), Buffer.from(body.assets[id]!, "base64"));
  return body;
}

export async function importStl(root: string, base64?: string) {
  if (!base64) throw Error("Supply base64 STL exported in mm.");
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length || bytes.length > limit) throw Error("Expected STL up to 32 MiB.");
  await fs.mkdir(root, { recursive: true });
  const temp = await fs.mkdtemp(path.join(root, "stl-"));
  try {
    const file = path.join(temp, "body.stl");
    await fs.writeFile(file, bytes);
    const { report, files } = await runCad(root, { action: "faceted", path: file }, "engineering");
    if (!files[0]) throw Error("No solid generated.");
    return { assetId: files[0].token, report };
  } finally { await fs.rm(temp, { recursive: true, force: true, maxRetries: 3 }); }
}

export async function packageCad(root: string, files: CadFile[], design: CadDesign, report: object) {
  const contents: Record<string, Uint8Array> = {
    "report.json": Buffer.from(JSON.stringify(report, null, 2)),
    "design.json": Buffer.from(JSON.stringify(design, null, 2)),
    "README.txt": Buffer.from("Review report.json before fabrication. Mechanical dimensions are in mm.\n" +
      "Model files retain assembly coordinates. Apply the reported orientation and profile in your slicer.\n" +
      "This review bundle contains no machine instructions. Back up the project separately to retain source STEP assets.\n"),
  };
  let total = 0;
  for (const f of files) {
    if (!/^[A-Za-z0-9_.-]+$/.test(f.file)) throw Error("Invalid artifact name.");
    const bytes = await fs.readFile(artifactPath(root, f));
    if (sha(bytes) !== f.token) throw Error("Assembly file changed.");
    total += bytes.length;
    if (total > 96 * 1024 * 1024) throw Error("Select fewer parts for this bundle.");
    contents[f.file] = bytes;
  }
  const archive = Buffer.from(zipSync(contents, { level: 3 }));
  if (archive.length > limit) throw Error("Bundle exceeds 32 MiB. Select fewer parts.");
  const result = { id: "review", token: sha(archive), file: "assembly-review.zip" };
  await atomicWrite(artifactPath(root, result), archive);
  return result;
}
