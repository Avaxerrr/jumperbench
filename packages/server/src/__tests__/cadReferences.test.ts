import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cadReferences } from "../cadReferences.js";
import { DiagramStateStore } from "../store.js";
import { CadAssemblyService } from "../cadAssembly.js";
import { runCad, artifactPath } from "../cadWorker.js";
import { defaultLayout } from "@jumperbench/core";

const cleanup: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  while (cleanup.length) await fs.rm(cleanup.pop()!, { recursive: true, force: true, maxRetries: 3 });
});
const label = { model: "Widget", revision: "A", sku: "M12", template: "raspberrypi/pico" };
const image = "iVBORw0KGgoAAAANSUhEUgAAAJAAAABgCAIAAAB9tmz2AAAAt0lEQVR42u3UsQ0AIRADQQ7R94vKTQtEiEezMZFHRyVp+k/dBMAETMCACZiAARMwAQMmYAIGTMAEDJhuaew8qpqWOlPyuTBfooAJGDABEzBgAiZgwARMwIAJmIABEzABEzBgAiZgwARMwIAJmIABEzABAyZgAgZMwAQMmIAJGDABEzBgAiZgwEwATMAEDJiACRgwARMwYAImYO9VSazgwgRMwIAJmIABEzABAyZgAgZMwAQMmK5oAZf0CbvQiKTIAAAAAElFTkSuQmCC";
async function setup() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jb-ref-"));
  cleanup.push(root);
  const store = new DiagramStateStore(root);
  for (const id of ["a", "b"]) await store.openDiagram({
    id, title: "Unit test", boards: [{ id: "cpu", template: "raspberrypi/pico" },
      { id: "other", template: "raspberrypi/pico-w" }], wires: [],
  });
  await store.linkWorkspace("a", root);
  const call = (op: string, extra = {}) => cadReferences(store, "a", { op, ...extra });
  return { root, store, call };
}

describe("reusable CAD references", () => {
  it("matches circuit template and SKU without downloading anything", async () => {
    const { call, store } = await setup();
    vi.stubGlobal("fetch", vi.fn());
    expect((await call("schema")).schema).toHaveProperty("oneOf");
    const service = new CadAssemblyService(store);
    const found = await service.request({ diagramId: "a", action: "references",
      reference: { op: "identify", componentId: "cpu" } });
    expect(found.candidates).toEqual(expect.arrayContaining([
      expect.objectContaining({ template: "raspberrypi/pico", exact: true, vendorIds: ["pico-r3"] }),
    ]));
    expect(await call("identify", { query: "SC0915" })).toMatchObject({ candidates: [{ sku: "SC0915" }] });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects unreviewed downloads, altered vendor files, unlinked and malformed inputs", async () => {
    const { call } = await setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unreviewed")));
    await expect(call("acquire", { vendorId: "unknown", file: "step" })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    await expect(call("acquire", { vendorId: "pico-r3", file: "step" })).rejects.toThrow("Manufacturer file changed");
    await expect(call("image", { path: "../other.png" })).rejects.toThrow("workspace");
    await expect(call("step", { label, source: "test", base64: "Zm9v" })).rejects.toThrow("Expected a STEP");
    await expect(call("photo", { label, source: "test", base64: image, height: 3 })).rejects.toThrow();
  });

  it.skipIf(!process.env.JUMPERBENCH_CAD_PYTHON)("recovers a calibrated silhouette and checks an independent measurement without changing geometry claims", async () => {
    const { call, store, root } = await setup();
    await fs.writeFile(path.join(root, "fixture.png"), Buffer.from(image, "base64"));
    expect(await call("image", { base64: image })).toMatchObject({ viewSize: [144, 96], image: { mimeType: "image/png" } });
    const params = { path: "fixture.png", label, source: "synthetic rectangle", height: 4,
      calibration: { from: [12, 18], to: [132, 18], mm: 30 },
      holes: [{ center: [72, 48], edge: [80, 48] }],
      marks: [{ id: "top", pixel: [72, 18], z: 4 }] };
    await expect(call("photo", { ...params, holes: [{ center: [12, 18], edge: [22, 18] }] })).rejects.toThrow("Through-holes");
    const result = await call("photo", params);
    expect(result).toMatchObject({
      body: { accuracy: "reconstructed", anchors: [{ id: "top", x: 0, y: 7.5, z: 4 }] },
      geometry: { solids: 1, bounds: { size: [30, 15, 4] }, volume: expect.closeTo(4 * (450 - Math.PI * 4), 4) },
    });
    expect(result.evidence).toMatchObject({ mmPerViewPixelNearCenter: [0.25, 0.25] });
    const corners = [[12, 18], [132, 18], [132, 78], [12, 78]];
    const rectified = await call("photo", { ...params, outline: corners, calibration: { corners, size: [30, 15] } });
    expect(rectified.geometry).toEqual(result.geometry);
    const reopened = new DiagramStateStore(root);
    expect(await cadReferences(reopened, "b", { op: "search", query: "M12" })).toMatchObject({ total: 2 });
    const key = result.key;
    const match = await call("image", { path: "fixture.png" });
    expect(match.candidates).toEqual(expect.arrayContaining([expect.objectContaining({ key, exactFile: true, distance: 0 })]));
    await expect(call("apply", { key, componentId: "other" })).rejects.toThrow("template");
    const prior = await store.getSnapshot("b");
    const patch = await cadReferences(reopened, "b", { op: "apply", key, componentId: "cpu" });
    expect(patch).toMatchObject({ patch: { upsert: [{ id: "cpu", accuracy: "reconstructed" }] } });
    expect(await store.getSnapshot("b")).toEqual(prior);
    const measured = { key, instrument: "test", date: "2026-01-02", sample: "fixture", source: "test", tolerance: .05 };
    expect(await call("verify", { ...measured, measuredSize: [30, 14, 4] })).toMatchObject({ measurement: { passed: false } });
    const anchor = { id: "top", position: [0, 7.5, 4], tolerance: 0.1 };
    expect(await call("verify", { ...measured, measuredSize: [30, 15, 4],
      measuredAnchors: [{ ...anchor, position: [0, 7, 4] }] })).toMatchObject({
      measurement: { passed: false, anchorChecks: [{ id: "top", error: 0.5, passed: false }] },
    });
    const confirmed = await call("verify", { ...measured, measuredSize: [30, 15, 4], measuredAnchors: [anchor] });
    expect(confirmed).toMatchObject({ body: { accuracy: "reconstructed" }, measurement: { passed: true } });
    expect(confirmed.key).not.toBe(key);
    expect((await call("get", { key })).evidence).not.toHaveProperty("measurement");
  }, 120000);

  it.skipIf(!process.env.JUMPERBENCH_CAD_PYTHON)("validates linked STEP solids and stages them across circuits, leaving design writes explicit", async () => {
    const { call, root, store } = await setup();
    const { files } = await runCad(root, { action: "export", board: defaultLayout("").board, formats: ["step"],
      bodies: [{ id: "part", role: "printable", x: 50, z: 3, features: [{ op: "add", shape: "cylinder", radius: 3, height: 5 }] }] });
    await fs.copyFile(artifactPath(root, files[0]!), path.join(root, "reference.stp"));
    const { key } = await call("step", { path: "reference.stp", label, source: "CAD sample" });
    const { patch } = await cadReferences(store, "b", { op: "apply", key, componentId: "cpu" });
    const cad = new CadAssemblyService(store);
    expect(await cad.request({ action: "inspect", diagramId: "b" })).toMatchObject({ revision: 0 });
    const edited = await cad.request({ action: "edit", diagramId: "b", patch, expectedRevision: 0 });
    expect(edited).toMatchObject({ revision: 1, design: { bodies: [{ x: -50, z: -3 }] } });
    expect((await cad.request({ action: "validate", diagramId: "b" })).report).toMatchObject({
      bodies: expect.arrayContaining([expect.objectContaining({ id: "cpu", solids: 1 })]),
    });
  }, 120000);
});
