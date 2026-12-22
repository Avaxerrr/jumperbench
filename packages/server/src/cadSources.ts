import fs from "node:fs/promises";
import path from "node:path";
import { atomicWrite, invokeCadWorker, readStep, sha } from "./cadWorker.js";

// Pinned resources, independent of component- or agent-provided metadata.
// A catalog change requires reviewing the mechanical revision and file contents.
export const vendorSources = {
  "pico-r3": {
    template: "raspberrypi/pico", model: "Raspberry Pi Pico", revision: "R3", sku: "SC0915",
    page: "https://www.raspberrypi.com/products/raspberry-pi-pico/",
    step: {
      url: "https://pip-assets.raspberrypi.com/categories/610-raspberry-pi-pico/documents/RP-008311-DS-1-Pico-R3-step.zip",
      digest: "4008e557bd80d75119872d10460d9f30f2e0faf210606d058bbe78cd6598c931",
    },
    drawing: {
      url: "https://pip-assets.raspberrypi.com/categories/610-raspberry-pi-pico/documents/RP-008307-DS-3-pico-datasheet.pdf",
      digest: "bc6c12c43cba947c61e76331fc6c0a9f979545ff50699b8934adcbc39d4410eb",
    },
    pcb: { width: 21, depth: 51, mountingPitch: [11.4, 47], drillDiameter: 2.1, drillTolerance: 0.05 },
  },
};

const maxBytes = 32 * 1024 * 1024;
export async function fetchSource(root: string, source: typeof vendorSources["pico-r3"]["step"], suffix: ".zip" | ".pdf") {
  const file = source.digest + suffix;
  const cached = await fs.readFile(path.join(root, file)).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== "ENOENT") throw err;
  });
  if (cached && sha(cached) === source.digest) return cached;
  const response = await fetch(source.url, { redirect: "error", signal: AbortSignal.timeout(45_000) });
  if (!response.ok || !response.body) throw Error("Manufacturer download failed, HTTP " + response.status);
  const chunks: Uint8Array[] = [];
  let n = 0;
  for await (const data of response.body) {
    n += data.length;
    if (n > maxBytes) throw Error("Manufacturer file exceeds 32 MiB.");
    chunks.push(data);
  }
  const bytes = Buffer.concat(chunks);
  if (sha(bytes) !== source.digest) throw Error("Manufacturer file changed. Check its revision before updating the catalog.");
  await atomicWrite(path.join(root, file), bytes);
  return bytes;
}

export async function readSource(root: string | undefined, input: { path?: string; base64?: string }, step: boolean) {
  if (Boolean(input.path) === Boolean(input.base64)) throw Error("Use exactly one linked path or base64 file.");
  let bytes: Buffer;
  if (input.path && step) bytes = await readStep(root, input.path);
  else if (input.path) {
    const parts = input.path.split("/");
    if (!root || !/\.(jpe?g|png|webp)$/i.test(input.path) ||
        parts.some(p => !p || p.startsWith(".") || /[\\:]/.test(p)))
      throw Error("Supply a JPEG, PNG or WebP inside the linked circuit workspace.");
    let file = await fs.realpath(root);
    for (const part of parts) {
      file = path.join(file, part);
      if ((await fs.lstat(file)).isSymbolicLink()) throw Error("Image links are unsupported.");
    }
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size > maxBytes) throw Error("Supply a regular image up to 32 MiB.");
    bytes = await fs.readFile(file);
  } else bytes = Buffer.from(input.base64!, "base64");
  if (!bytes.length || bytes.length > maxBytes) throw Error("Files must be non-empty and at most 32 MiB.");
  if (step && !bytes.subarray(0, 256).toString("ascii").includes("ISO-10303-21")) throw Error("Expected a STEP model.");
  return bytes;
}

export async function reconstruct(cwd: string, input: object, bytes: Buffer) {
  await fs.writeFile(path.join(cwd, "input.bin"), bytes, { flag: "wx" });
  const output = await invokeCadWorker(cwd, input, "reconstruct");
  const result: Record<string, unknown> = JSON.parse(output);
  if (result.error) throw Error(String(result.error));
  return result;
}
