import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import { registerPartPackage } from "@jumperbench/core";
import { workflowExample } from "../../../core/src/parts/examples/workflow.example.js";
import { topologyExample } from "../../../core/src/parts/examples/topology.example.js";

const expectedKeys = ["query", "semanticColors", "dupontColors", "boardTemplates", "components", "userLibrary"].sort();
const libraryItem = { id: "reference-custom", label: "Reference sensor", description: "Saved reference part",
  savedAt: "2026-12-08T00:00:00.000Z", spec: { name: "Custom sensor", kind: "module", voltage: "3.3V" } };

describe("topic-specific MCP references", () => {
  let dataDir: string;
  let client: Client;
  let fixture: ReturnType<typeof createJumperBenchMcpServer>;

  beforeAll(() => {
    registerPartPackage(workflowExample);
    registerPartPackage(topologyExample);
  });

  beforeEach(async () => {
    dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-reference-topics-"));
    fixture = createJumperBenchMcpServer({ dataDir });
    await fixture.store.saveUserLibrary([libraryItem]);
    client = new Client({ name: "reference-topic-test", version: "1" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([fixture.server.connect(serverTransport), client.connect(clientTransport)]);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.allSettled([client?.close(), fixture?.server.close()]);
    if (dataDir) {
      expect(path.dirname(path.resolve(dataDir))).toBe(path.resolve(os.tmpdir()));
      expect(path.basename(dataDir)).toMatch(/^jumperbench-reference-topics-/);
      await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });

  async function reference(args: { topic?: "all" | "workflow" | "colors" | "components"; query?: string } = {}) {
    const result = await client.callTool({ name: "get_jumperbench_reference", arguments: args });
    expect(result.isError).toBeFalsy();
    const data = result.structuredContent!;
    expect(Object.keys(data).sort()).toEqual(expectedKeys);
    for (const key of expectedKeys.filter(key => key !== "query")) expect(Array.isArray(data[key])).toBe(true);
    const text = result.content.filter(item => item.type === "text").map(item => item.text).join("\n");
    return { data, text };
  }

  it("keeps the default full reference and whitespace queries equivalent", async () => {
    const full = await reference({ topic: "all" });
    expect(await reference()).toEqual(full);
    expect(await reference({ topic: "all", query: "   " })).toEqual(full);
    expect(full.text).toContain("Token-Efficient AI Agent Workflow");
    expect(full.text).toContain("Wire Color Presets");
    expect(full.text).toContain("Manufacturer-Grounded Board Templates");
    expect(full.data.semanticColors).toContain("gnd");
    expect(full.data.dupontColors).toContain("black");
    expect(full.data.userLibrary).toEqual([libraryItem]);
  });

  it.each(["workflow", "colors"] as const)("%s keeps its complete instructions without catalog data or library access", async topic => {
    const readLibrary = vi.spyOn(fixture.store, "getUserLibrary");
    const plain = await reference({ topic });
    const filtered = await reference({ topic, query: " ReGuLaTor " });
    expect(filtered.text).toBe(plain.text);
    expect(plain.data.query).toBeNull();
    expect(filtered.data.query).toBe("regulator");
    expect(filtered.data.boardTemplates).toEqual([]);
    expect(filtered.data.components).toEqual([]);
    expect(filtered.data.userLibrary).toEqual([]);
    expect(readLibrary).not.toHaveBeenCalled();
    if (topic === "colors") {
      expect(plain.data.semanticColors).toContain("gnd");
      expect(plain.data.dupontColors).toHaveLength(10);
      expect(plain.text).toContain("Custom `#RRGGBB`");
    } else {
      expect(plain.data.semanticColors).toEqual([]);
      expect(plain.data.dupontColors).toEqual([]);
      expect(plain.text).toContain("expectedRevision");
      expect(plain.text).toContain("dryRun: true");
    }
  });

  it("components keeps the same catalog, capabilities, and library as all without unrelated colors", async () => {
    const full = await reference({ topic: "all" });
    const catalog = await reference({ topic: "components" });
    for (const key of ["boardTemplates", "components", "userLibrary"])
      expect(catalog.data[key]).toEqual(full.data[key]);
    expect(catalog.data.components).toContainEqual(expect.objectContaining({ templateId: "regulator-3v3",
      capabilities: expect.objectContaining({ wiring: true, simulation: "model" }) }));
    expect(catalog.text).toContain("Reference sensor");
    expect(catalog.data.semanticColors).toEqual([]);
    expect(catalog.data.dupontColors).toEqual([]);
    expect(await reference({ topic: "components", query: "  " })).toEqual(catalog);
  });

  it.each(["regulator", "no-such-reference-part"])("all with query %s keeps historical color metadata and filtered component details", async query => {
    const full = await reference({ topic: "all", query });
    const narrow = await reference({ topic: "components", query });
    expect(full.text).toBe(narrow.text);
    expect(full.data.components).toEqual(narrow.data.components);
    if (query === "regulator") expect(full.data.components).toEqual(expect.arrayContaining([expect.objectContaining({ templateId: "regulator-3v3" })]));
    else expect(full.data.components).toHaveLength(0);
    expect(full.data.semanticColors).toContain("gnd");
    expect(full.data.dupontColors).toHaveLength(10);
  });

  it("narrow manufacturer queries retain exact pin IDs and all matching templates", async () => {
    const full = await reference({ topic: "all", query: "arduino uno" });
    const narrow = await reference({ topic: "components", query: "arduino uno" });
    expect(narrow.text).toBe(full.text);
    expect(narrow.text).toContain("pins:");
    expect(narrow.text).toContain("D13");
    expect(narrow.data.boardTemplates).toContainEqual(expect.objectContaining({ template: "arduino/uno-r3" }));
    expect(narrow.data.components).toEqual(full.data.components);
  });

  it.each([
    ["example workflow controller", ["VCC", "GND", "CS", "SDA", "SCL"]],
    ["example dual bridge", ["A_IN", "B_IN", "A_OUT", "B_OUT"]],
    ["example workflow peripheral", ["VCC", "GND", "CS", "SDA"]],
  ] as const)("reveals inherited effective pins for %s so custom circuits can be wired", async (query, pins) => {
    const result = await reference({ topic: "components", query });
    expect(result.data.components).toHaveLength(1);
    expect(result.data.components).toContainEqual(expect.objectContaining({ pinIds: [...pins] }));
    expect(result.text).toContain(`pins: ${pins.join(", ")}`);
  });

  it("keeps broad catalogs compact while focused discrete queries reveal exact pins", async () => {
    for (const topic of ["all", "components"] as const) {
      const broad = await reference({ topic });
      for (const entry of broad.data.components as Record<string, unknown>[]) expect(entry).not.toHaveProperty("pinIds");
    }
    const narrow = await reference({ topic: "components", query: "regulator" });
    expect(narrow.data.components).toContainEqual(expect.objectContaining({ pinIds: ["IN", "GND", "OUT"] }));
    expect(narrow.text).toContain("pins: IN, GND, OUT");
  });

  it("gives agents the exact winding and real phase terminals without suggesting motor simulation", async () => {
    const motor = await reference({ topic: "components", query: "EMAX 2207 1900KV" });
    expect(motor.data.components).toEqual([expect.objectContaining({
      templateId: "emax/eco-ii-2207-1900kv", manufacturer: "EMAX", datasheetUrl: expect.stringMatching(/^https:/),
      pinIds: ["U", "V", "W"], capabilities: expect.objectContaining({ simulation: "reference" }),
    })]);
    expect(motor.text).toContain("catalogId: emax/eco-ii-2207-1900kv");
    const esc = await reference({ topic: "components", query: "speedybee/bls-55a" });
    expect(esc.text).not.toContain("3.3V");
    expect(esc.data.components).toContainEqual(expect.objectContaining({
      pinIds: expect.arrayContaining(["BAT_POS", "BAT_NEG", "U1", "V1", "W1", "S1", "S4"]),
    }));
  });

  it("summarizes each family once and expands all matching options in a focused search", async () => {
    const broad = await reference({ topic: "components" });
    expect(broad.data.components).toContainEqual(expect.objectContaining({ label: "Resistor",
      variants: ["resistor-220", "resistor-330", "resistor-1k", "resistor-4k7", "resistor-10k", "resistor-100k"] }));
    const resistors = await reference({ topic: "components", query: "resistor" });
    const cap = await reference({ topic: "components", query: "capacitor-100nf" });
    expect(cap.text).toContain("Ceramic · open circuit at steady-state DC");
    expect(cap.text).toContain("Electrolytic is polarized");
    for (const templateId of ["resistor-220", "resistor-4k7", "resistor-100k"]) {
      expect(resistors.data.components).toContainEqual(expect.objectContaining({ templateId,
        props: expect.objectContaining({ resistanceOhms: [1, 10000000] }) }));
    }
    const led = await reference({ topic: "components", query: "blue LED" });
    expect(led.data.components).toContainEqual(expect.objectContaining({ templateId: "led-blue", pinIds: ["A", "K"],
      props: expect.objectContaining({ color: expect.arrayContaining(["Blue", "#RRGGBB"]), diameterMm: ["3", "5", "10"] }) }));
    const exact = await reference({ topic: "components", query: "barrel-jack-5521" });
    expect(exact.data.components).toEqual([expect.objectContaining({ templateId: "barrel-jack-5521",
      pinIds: ["DC_IN", "CENTER", "SLEEVE"] })]);
  });

  it("creates configured presets, switches variants safely and preserves connected terminals", async () => {
    const diagramId = "switch-preset";
    const create = await client.callTool({ name: "render_wiring_diagram", arguments: { spec: {
      id: diagramId, title: "Presets", boards: [
        { id: "l", catalogId: "led-red", props: { color: "#ABCDEF", diameterMm: 10 } },
        { id: "r", catalogId: "resistor-220", props: { resistanceOhms: 8200 } },
        { id: "j", catalogId: "barrel-jack-5521-switched" },
      ], wires: [{ from: "j.NC", to: "r.A" }],
    } } });
    expect(create.isError).toBeFalsy();
    const base = (await fixture.store.getSnapshot(diagramId))!;
    expect(base.spec.boards[0]).toMatchObject({ value: "#ABCDEF" });
    expect(base.spec.boards[1]).toMatchObject({ value: "8.2kΩ" });
    const edit = (catalogId: string) => client.callTool({ name: "edit_wiring_diagram", arguments: {
      diagramId, expectedRevision: base.revision, updateBoards: [{ id: "j", catalogId }],
    } });
    expect((await edit("barrel-jack-5521")).isError).toBe(true);
    expect((await fixture.store.getSnapshot(diagramId))!.revision).toBe(base.revision);
    expect((await edit("barrel-jack-5525-switched")).isError).toBeFalsy();
    const changed = (await fixture.store.getSnapshot(diagramId))!;
    expect(changed.spec.boards[2]).toMatchObject({ catalogId: "barrel-jack-5525-switched", props: { innerMm: 2.5 } });
    expect(changed.spec.wires).toEqual(base.spec.wires);
  });

  it("preserves saved-part search and leaves the saved library unchanged", async () => {
    const saved = await reference({ topic: "components", query: "reference sensor" });
    expect(saved.data.userLibrary).toEqual([libraryItem]);
    expect(saved.text).toContain("Reference sensor");
    expect((await reference({ topic: "components", query: "regulator" })).data.userLibrary).toEqual([]);
    expect(await fixture.store.getUserLibrary()).toEqual([libraryItem]);
  });

  it("unmatched component queries return empty arrays and a readable explanation", async () => {
    const missing = await reference({ topic: "components", query: "no-such-reference-part" });
    expect(missing.text).toContain("No matching boards or components found");
    for (const key of expectedKeys.filter(key => key !== "query")) expect(missing.data[key]).toEqual([]);
  });
});
