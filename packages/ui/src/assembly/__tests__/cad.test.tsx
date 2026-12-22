// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { printerSettings, computeDiagram, defaultLayout, normalizeWiringSpec } from "@jumperbench/core";
import { AssemblyViewer } from "../AssemblyViewer.js";
import { readStl, type CadRequest, type CadSnapshot, type CadTransport } from "../cad.js";
import type { SceneData } from "../viewer.js";

const scene = vi.hoisted(() => ({ update: vi.fn<(data: SceneData) => void>(), dispose: vi.fn() }));
vi.mock("../viewer.js", () => ({ createViewer: () => scene }));

// One binary STL triangle, in worker coordinates.
function triangle() {
  const bytes = new Uint8Array(134);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, 1, true);
  [0, 0, 1, 1, 2, 3, 4, 2, 3, 1, 5, 3].forEach((n, i) => view.setFloat32(84 + 4 * i, n, true));
  return bytes;
}

const computed = computeDiagram(normalizeWiringSpec({
  id: "test", title: "Test",
  boards: [{ id: "r", kind: "resistor", value: "100" }], wires: [],
}));
const root = document.createElement("div");
document.body.appendChild(root);
const click = async (text: string) => {
  const button = [...root.querySelectorAll("button")].find(b => b.textContent === text)!;
  await act(async () => { button.click(); });
};
const latest = () => scene.update.mock.lastCall![0];
const layout = defaultLayout("60 × 90 mm");
const initial: CadSnapshot = {
  revision: 2, diagramRevision: 1, design: { layout, bodies: [] }, stale: false,
  components: [{ id: "r", label: "Resistor", x: 0, y: 0, z: 0, angle: 0,
    accuracy: "measured", source: "Calipers", envelope: { shape: "box" } }],
  preview: { meshes: [{ id: "case-lid", token: "lid" }, { id: "r", token: "ref" }], report: { issues: [
    { severity: "warning", ids: ["r"], code: "unconfirmed", message: "Check the resistor." },
  ] } },
};
async function open(api?: CadTransport) {
  await act(async () => { render(<AssemblyViewer computed={computed} onClose={() => {}} diagramId="test" cad={api} />, root); });
  // Let the initial inspection and mesh downloads settle.
  await act(async () => {});
  await act(async () => {});
}

afterEach(() => {
  act(() => render(null, root));
  vi.useRealTimers();
  localStorage.clear();
  vi.clearAllMocks();
});

describe("CAD preview", () => {
  it("reviews with a versioned printer or explicit settings while keeping CAD edits separate", async () => {
    const settings = printerSettings();
    const state = { ...initial, design: { ...initial.design, bodies: [{ role: "printable", id: "lid" }] },
      preview: { ...initial.preview, report: { bodies: [{ id: "lid", role: "printable", bounds: { size: [301,302,10] } }] } } };
    const api = vi.fn(async (_id: string, req: CadRequest) => {
      if (req.action === "profiles") return { version: 4, defaultId: "generic",
        profiles: [{ id: "generic", name: "Generic FDM", settings, builtin: true }] };
      if (req.action === "mesh") return { base64: btoa(String.fromCharCode(...triangle())) };
      return state;
    });
    await open(api as CadTransport);
    await click("Print");
    expect(root.textContent).toContain("Outside build volume · lid");
    await click("Run print review");
    expect(api).toHaveBeenCalledWith("test", { action: "workflow", expectedRevision: 2, profileId: "generic",
      profileVersion: 4, layer: undefined, minWall: 1, clearance: 0.4 });
    await click("Edit settings");
    const material = root.querySelector<HTMLSelectElement>('select[aria-label="Material"]')!;
    await act(async () => { material.value = "petg"; material.dispatchEvent(new Event("change")); });
    await click("Checks");
    await click("Print");
    expect(root.querySelector<HTMLInputElement>('input[aria-label="Shrinkage (%)"]')?.value).toBe("0.5");
    await click("Run print review");
    expect(api).toHaveBeenCalledWith("test", { action: "workflow", expectedRevision: 2,
      profile: printerSettings({ preset: "petg" }), layer: undefined, minWall: 1, clearance: 0.4 });
    expect(api.mock.calls.some(([,r]) => r.action === "saveLayout")).toBe(false);
  });

  it("maps board X/Y/Z millimetres into the viewer and rejects truncated geometry", () => {
    const geometry = readStl(triangle());
    expect(geometry.boundingBox!.min.toArray()).toEqual([1, 3, -5]);
    expect(geometry.boundingBox!.max.toArray()).toEqual([4, 3, -2]);
    geometry.dispose();
    expect(() => readStl(triangle().slice(0, 132))).toThrow("Invalid CAD mesh");
  });

  it("loads solids, filters the lid, reports warnings and drops obsolete meshes after an agent edit", async () => {
    vi.useFakeTimers();
    let state = initial;
    const api = vi.fn(async (_id: string, request: CadRequest) => {
      if (request.action === "profiles") return { version: 0, defaultId: "generic", profiles: [] };
      if (request.action === "mesh") return { base64: btoa(String.fromCharCode(...triangle())) };
      if (request.action === "poll") return { ...state, hasPreview: !!state.preview };
      return state;
    });
    await open(api as CadTransport);
    expect(latest().board.width).toBe(60);
    expect(latest().cad?.meshes.map(m => m.id)).toEqual(["case-lid", "r"]);
    expect(latest().cad?.hidden.has("case-lid")).toBe(true);
    await click("Lid");
    expect(latest().cad?.hidden.has("case-lid")).toBe(false);
    expect(latest().cad?.illustrated).toBe(false);
    await click("Illustrations");
    expect(latest().cad?.illustrated).toBe(true);
    expect(root.textContent).toContain("GLB use illustrations");
    await click("Checks");
    await click("Check the resistor.");
    expect(root.textContent).toContain("Calipers");
    expect(latest().cad?.selected).toBe("r");
    state = { ...initial, revision: 3, preview: undefined, stale: true };
    await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
    expect(latest().cad).toBeUndefined();
    expect(root.textContent).toContain("The circuit has changed");
    await click("Layout");
    await click("Board");
    expect(latest().board.width).toBe(50);
    expect(api.mock.calls.some(([, req]) => req.action === "saveLayout")).toBe(false);
  });

  it("sends the local layout only after confirmation, targeting the inspected revision", async () => {
    const api = vi.fn(async (_id: string, req: CadRequest) => req.action === "profiles" ? { version: 0, defaultId: "generic", profiles: [] } : ({ ...initial, preview: undefined,
      revision: req.action === "saveLayout" ? 3 : 2, hasPreview: false }));
    await open(api as CadTransport);
    await click("CAD");
    await click("Files");
    await click("Share browser layout");
    expect(api.mock.calls.some(([, req]) => req.action === "saveLayout")).toBe(false);
    await click("Replace shared layout");
    expect(api).toHaveBeenCalledWith("test", { action: "saveLayout", expectedRevision: 2, layout: defaultLayout("Test") });
  });

  it("drops old evidence when Lift changes to zero, including after sharing the layout", async () => {
    const measured = { lift: 2, accuracy: "verified", source: "Calipers" };
    const storage = "jumperbench.assembly.v1.test";
    localStorage.setItem(storage, JSON.stringify({ version: 1, ...layout, edits: { r: measured } }));
    const api = vi.fn(async (_id: string, req: CadRequest) => req.action === "profiles"
      ? { version: 0, defaultId: "generic", profiles: [] } : { ...initial, preview: undefined });
    await open(api as CadTransport);
    await click("Parts 1");
    await act(async () => { root.querySelector<HTMLButtonElement>('.jb-assembly-parts button[title="r"]')!.click(); });
    const lift = [...root.querySelectorAll("label")].find(l => l.textContent === "Lift")!.querySelector("input")!;
    expect(lift.value).toBe("2");
    await act(async () => { lift.value = "0"; lift.dispatchEvent(new Event("change")); });
    const saved = () => JSON.parse(localStorage.getItem(storage)!).edits.r;
    expect(saved()).toEqual({ lift: 0, accuracy: "estimated" });
    await act(async () => { root.querySelector<HTMLButtonElement>('[aria-label="Undo layout change"]')!.click(); });
    expect(saved()).toEqual(measured);
    await act(async () => { root.querySelector<HTMLButtonElement>('[aria-label="Redo layout change"]')!.click(); });
    await click("CAD");
    await click("Files");
    await click("Share browser layout");
    await click("Replace shared layout");
    expect(api).toHaveBeenCalledWith("test", { action: "saveLayout", expectedRevision: 2,
      layout: { ...layout, edits: { r: { lift: 0, accuracy: "estimated" } } } });
  });

  it("keeps standalone previews independent of the CAD service", async () => {
    await open();
    expect(root.querySelector("nav")!.textContent).not.toContain("CAD");
    expect(latest().board.width).toBe(50);
  });
});
