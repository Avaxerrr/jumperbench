import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { expect, it, vi } from "vitest";
import { computeDiagram, normalizeWiringSpec, renderDiagramSvg, WiringSpecSchema } from "@jumperbench/core";
import { buildStandaloneHtml } from "../htmlBuilder.js";

it("preserves full power data in JSON/HTML while keeping hostile evidence inert", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "jb-profile-export-"));
  const template = path.join(dir, "viewer.html");
  await fs.writeFile(template, '<html><head><title>Fixture</title></head><body>Viewer fixture</body></html>');
  vi.stubEnv("JUMPERBENCH_APP_HTML", template);
  try {
    const evidence = '</script><script>globalThis.profileInjection=1</script>&\u2028\u2029end';
    const raw = { title: "Profile export", boards: [{ id: "custom", kind: "module", name: "Custom module", pins: { left: ["VCC", "GND"] },
      powerProfile: { version: 1, kind: "load", selectedMode: "on", evidence: { basis: "configured", source: evidence },
        modes: [{ id: "on", loads: [{ id: "logic", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4, maxVoltageV: 6,
          model: { type: "constant-current", typicalMa: 0, peakMa: 0 } }] }] } }], wires: [] };
    const spec = WiringSpecSchema.parse(JSON.parse(JSON.stringify(raw)));
    expect(spec.boards[0]!.powerProfile).toEqual(raw.boards[0]!.powerProfile);
    const html = await buildStandaloneHtml(spec, { wiredKeys: [], colorOverrides: {}, updatedAt: "2026-12-10", specOverride: spec });
    expect(html).not.toContain(evidence);
    expect(html).not.toContain('</script><script>globalThis.profileInjection');
    const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]!;
    const scope = { window: {} as Record<string, unknown> };
    vm.runInNewContext(script, scope, { timeout: 1000 });
    expect(scope.window.__JUMPERBENCH_SPEC__).toEqual(spec);
    expect((scope.window.__JUMPERBENCH_SAVED_STATE__ as { specOverride: unknown }).specOverride).toEqual(spec);
    expect((scope as Record<string, unknown>).profileInjection).toBeUndefined();
    const svg = renderDiagramSvg(computeDiagram(normalizeWiringSpec(spec)));
    expect(svg).toContain('<svg ');
    expect(svg).not.toContain(evidence);
    expect(svg).not.toContain('<script>');
  } finally {
    vi.unstubAllEnvs();
    const resolved = path.resolve(dir);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("jb-profile-export-")) throw Error("Unexpected fixture directory");
    await fs.rm(resolved, { recursive: true, force: true });
  }
});
