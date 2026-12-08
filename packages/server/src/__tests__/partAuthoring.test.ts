import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { registerPartPackage } from "@jumperbench/core";
import { workflowExample } from "../../../core/src/parts/examples/workflow.example.js";
import { topologyExample } from "../../../core/src/parts/examples/topology.example.js";
import { moduleExample } from "../../../core/src/parts/examples/module.example.js";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("exposes a registered module through MCP search and accepts its one-line board spec", async () => {
  registerPartPackage(moduleExample);
  registerPartPackage(workflowExample);
  registerPartPackage(topologyExample);
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-part-authoring-"));
  const { server } = createJumperBenchMcpServer({ dataDir });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "part-authoring-test", version: "1" });
  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    const reference = await client.callTool({ name: "get_jumperbench_reference", arguments: { topic: "components", query: "example i2c" } });
    expect(reference.isError).toBeFalsy();
    expect(reference.structuredContent?.components).toContainEqual(expect.objectContaining({ templateId: "example/i2c-sensor", capabilities: expect.objectContaining({simulation: "supply-load"}) }));
    const rendered = await client.callTool({ name: "render_wiring_diagram", arguments: {
      dryRun: true, spec: { title: "MCP part starter", boards: [{ id: "sensor", template: "example/i2c-sensor" }], wires: [] },
    } });
    expect(rendered.isError).toBeFalsy();
    expect(rendered.structuredContent?.valid).toBe(true);
    const family = await client.callTool({ name: "get_jumperbench_reference", arguments: { topic: "components", query: "example workflow peripheral" } });
    expect(family.isError).toBeFalsy();
    expect(family.structuredContent?.components).toContainEqual(expect.objectContaining({ templateId: "example-workflow-peripheral", capabilities: expect.objectContaining({ simulation: "model", properties: true }) }));
    const workflow = await client.callTool({ name: "render_wiring_diagram", arguments: { dryRun: true, spec: {
      title: "MCP registered workflow", boards: [{ id: "s", kind: "example-topology-source" }, { id: "c", template: "example/workflow-controller" },
        { id: "b1", kind: "example-topology-bridge" }, { id: "b2", kind: "example-topology-bridge" }, { id: "load", kind: "example-workflow-peripheral" }],
      wires: [{ from: "s.A", to: "b1.A_IN" }, { from: "b1.A_OUT", to: "b2.A_IN" }, { from: "b2.A_OUT", to: "c.VCC" },
        { from: "c.VCC", to: "load.VCC" }, { from: "s.GND", to: "c.GND" }, { from: "c.GND", to: "load.GND" }, { from: "c.CS", to: "load.CS" }],
    } } });
    expect(workflow.isError).toBeFalsy();
    expect(workflow.structuredContent?.valid).toBe(true);
  } finally {
    await client.close();
    await server.close();
    await fs.rm(dataDir, {recursive:true, force:true});
  }
});
