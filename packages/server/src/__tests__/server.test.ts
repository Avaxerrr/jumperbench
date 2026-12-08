import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import {
  JUMPERBENCH_UI_RESOURCE_URI,
  buildStandaloneHtml,
  createJumperBenchMcpServer,
} from "../index.js";
import { APP_VERSION } from "../version.js";

const SAMPLE_SPEC = {
  title: "Uno + LED Test",
  boards: [
    {
      id: "uno",
      name: "Arduino Uno",
      kind: "mcu" as const,
      voltage: "5V",
      pins: { right: ["D13", "GND"] },
    },
    {
      id: "led",
      name: "LED Module",
      kind: "actuator" as const,
      voltage: "5V",
      pins: { left: ["IN", "GND"] },
    },
  ],
  wires: [
    { from: "uno.D13", to: "led.IN", color: "green" },
    { from: "uno.GND", to: "led.GND", color: "gnd" },
  ],
};

describe("jumperbench server & MCP Apps integration", () => {
  it("builds a self-contained standalone HTML file with safely escaped inline spec", async () => {
    const html = await buildStandaloneHtml({
      ...SAMPLE_SPEC,
      description: "Avoid </script> breakout",
    });
    expect(html).toContain("window.__JUMPERBENCH_SPEC__");
    expect(html).not.toContain("Avoid </script> breakout");
    expect(html).toContain("\\u003c/script\\u003e");
  });

  it("exposes MCP App UI resource, renders diagrams, and persists app-only state", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-test-"));
    const htmlOut = path.join(tmpDir, "out.html");
    const svgOut = path.join(tmpDir, "out.svg");

    const { server } = createJumperBenchMcpServer({ dataDir: tmpDir });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "jumperbench-test-client", version: "0.1.0" });

    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    expect(client.getServerVersion()?.version).toBe(APP_VERSION);

    // 1. Verify UI resource serves bundled single-file MCP App HTML
    const resource = await client.readResource({ uri: JUMPERBENCH_UI_RESOURCE_URI });
    expect(resource.contents[0]?.mimeType).toBe(RESOURCE_MIME_TYPE);
    expect("text" in resource.contents[0]! ? resource.contents[0].text : "").toContain("<!doctype html>");

    // 2. Call get_jumperbench_reference (compact color + component reference + filtered query)
    const refRes = await client.callTool({
      name: "get_jumperbench_reference",
      arguments: { topic: "all" },
    });
    expect(refRes.isError).toBeFalsy();
    expect(JSON.stringify(refRes.content)).toContain("3v3");
    expect(JSON.stringify(refRes.content)).toContain("resistor");

    const filteredRef = await client.callTool({
      name: "get_jumperbench_reference",
      arguments: { topic: "components", query: "oled" },
    });
    expect(filteredRef.isError).toBeFalsy();
    const filteredText = JSON.stringify(filteredRef.content);
    expect(filteredText).toContain("solomon/ssd1306-oled-096");
    expect(filteredText).toContain("SDA");
    expect(filteredText).not.toContain("st/l298n-motor-driver");

    // 2b. Verify dryRun validation mode
    const dryRes = await client.callTool({
      name: "render_wiring_diagram",
      arguments: { spec: SAMPLE_SPEC, dryRun: true },
    });
    expect(dryRes.isError).toBeFalsy();
    expect((dryRes.structuredContent as { valid?: boolean }).valid).toBe(true);

    // 3. Call render_wiring_diagram and verify structuredContent + HTML/SVG fallback exports
    const renderRes = await client.callTool({
      name: "render_wiring_diagram",
      arguments: {
        spec: SAMPLE_SPEC,
        outputHtmlPath: htmlOut,
        outputSvgPath: svgOut,
      },
    });
    expect(renderRes.isError).toBeFalsy();
    const structured = renderRes.structuredContent as {
      diagramId: string;
      summary: { boardCount: number; wireCount: number; errorCount: number };
    };
    expect(structured.summary.boardCount).toBe(2);
    expect(structured.summary.wireCount).toBe(2);
    expect(structured.summary.errorCount).toBe(0);

    const htmlStat = await fs.stat(htmlOut);
    const svgStat = await fs.stat(svgOut);
    expect(htmlStat.size).toBeGreaterThan(50_000);
    expect(svgStat.size).toBeGreaterThan(500);

    // 4. Persist desk checklist & custom color via app-only tool and verify hydration on re-render
    await client.callTool({
      name: "save_diagram_state",
      arguments: {
        diagramId: structured.diagramId,
        wiredKeys: ["led.GND--uno.GND"],
        colorOverrides: { "led.IN--uno.D13": "purple" },
      },
    });

    const rerenderRes = await client.callTool({
      name: "render_wiring_diagram",
      arguments: { spec: SAMPLE_SPEC },
    });
    const rerenderStructured = (rerenderRes._meta as { snapshot: unknown }).snapshot as {
      savedState: { wiredKeys: string[]; colorOverrides: Record<string, string> };
    };
    expect(rerenderStructured.savedState.wiredKeys).toEqual(["led.GND--uno.GND"]);
    expect(rerenderStructured.savedState.colorOverrides["led.IN--uno.D13"]).toBe("purple");

    await client.close();
    await server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("supports low-token incremental edits via edit_wiring_diagram", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-edit-test-"));
    const { server } = createJumperBenchMcpServer({ dataDir: tmpDir });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "jumperbench-edit-client", version: "0.1.0" });

    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    // Calling edit before any diagram exists returns a clear error
    const emptyEdit = await client.callTool({
      name: "edit_wiring_diagram",
      arguments: { addBoards: [{ id: "r1", kind: "resistor", value: "220Ω" }] },
    });
    expect(emptyEdit.isError).toBe(true);

    // Seed initial diagram
    const initRes = await client.callTool({
      name: "render_wiring_diagram",
      arguments: { spec: SAMPLE_SPEC },
    });
    expect(initRes.isError).toBeFalsy();

    const target = initRes.structuredContent as { diagramId: string; revision: number };

    // Insert a 220Ω resistor in series between uno.D13 and led.IN without resending full spec
    const patchRes = await client.callTool({
      name: "edit_wiring_diagram",
      arguments: {
        diagramId: target.diagramId, expectedRevision: target.revision,
        addBoards: [{ id: "r1", kind: "resistor", value: "220Ω" }],
        removeWires: [{ from: "uno.D13", to: "led.IN" }],
        addWires: [
          { from: "uno.D13", to: "r1.A", color: "green" },
          { from: "r1.B", to: "led.IN", color: "green" },
        ],
        updateBoards: [{ id: "r1", value: "330Ω" }],
      },
    });
    expect(patchRes.isError).toBeFalsy();
    const patched = patchRes.structuredContent as {
      spec: { boards: Array<{ id: string; value?: string }>; wires: Array<{ from: string; to: string }> };
      appliedChanges: string[];
      summary: { boardCount: number; wireCount: number; errorCount: number };
    };
    expect(patched.summary.boardCount).toBe(3);
    expect(patched.summary.wireCount).toBe(3);
    expect(patched.summary.errorCount).toBe(0);
    const readPatched = await client.callTool({ name: "read_wiring_diagram", arguments: { diagramId: target.diagramId } });
    expect((readPatched.structuredContent as typeof patched).spec.boards.find((b) => b.id === "r1")?.value).toBe("330Ω");
    expect(patchRes.structuredContent).not.toHaveProperty("spec");
    expect(patched.appliedChanges.length).toBeGreaterThanOrEqual(3);

    // dryRun validates without mutating stored diagram
    const dryPatch = await client.callTool({
      name: "edit_wiring_diagram",
      arguments: {
        diagramId: target.diagramId, expectedRevision: (patchRes.structuredContent as { revision: number }).revision,
        removeBoards: ["r1"],
        dryRun: true,
      },
    });
    expect(dryPatch.isError).toBeFalsy();
    expect((dryPatch.structuredContent as { summary: { boardCount: number } }).summary.boardCount).toBe(2);

    // Re-opening last diagram still has r1 because previous call was dryRun
    const reopen = await client.callTool({
      name: "render_wiring_diagram",
      arguments: {},
    });
    expect((reopen.structuredContent as { summary: { boardCount: number } }).summary.boardCount).toBe(3);

    // Now remove r1 for real and confirm its attached wires are cleaned up
    const removeRes = await client.callTool({
      name: "edit_wiring_diagram",
      arguments: { diagramId: target.diagramId, expectedRevision: (patchRes.structuredContent as { revision: number }).revision, removeBoards: ["r1"] },
    });
    expect(removeRes.isError).toBeFalsy();
    const removed = removeRes.structuredContent as {
      summary: { boardCount: number; wireCount: number };
    };
    expect(removed.summary.boardCount).toBe(2);
    expect(removed.summary.wireCount).toBe(1);

    await client.close();
    await server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });
});
