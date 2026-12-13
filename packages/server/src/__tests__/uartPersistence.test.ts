import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("saves UART assignments through MCP edits, history and reload", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-uart-"));
  const diagramId = "uart-test";
  const spec = {
    id: diagramId, title: "UART directions",
    boards: [
      { id: "esp", template: "espressif/esp32-s3-devkitc-1-n16r8" },
      { id: "gnss", pins: { left: ["TX", "GND"] } },
    ],
    wires: [{ from: "esp.GND", to: "gnss.GND" }, { from: "gnss.TX", to: "esp.GPIO17" }],
  };
  const open = async () => {
    const { server } = createJumperBenchMcpServer({ dataDir });
    const client = new Client({ name: "uart-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(b), client.connect(a)]);
    return { server, client };
  };
  let session = await open();
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await session.client.callTool({ name, arguments: args });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    return result.structuredContent as Record<string, any>;
  };
  const validate = (expectedRevision: number) =>
    call("render_wiring_diagram", { diagramId, expectedRevision, dryRun: true });
  const edit = (expectedRevision: number, uartRoles: Record<string, string>) =>
    call("edit_wiring_diagram", { diagramId, expectedRevision, updateBoards: [{ id: "esp", uartRoles }] });
  try {
    const rx = { GPIO17: "uart_rx" };
    const preview = await call("render_wiring_diagram", { dryRun: true, spec: {
      ...spec, boards: [{ ...spec.boards[0], uartRoles: rx }, spec.boards[1]],
    } });
    expect(preview.issues).toEqual([]);
    const initial = await call("render_wiring_diagram", { spec });
    expect(initial.summary.warningCount).toBe(0);
    expect(initial.issues[0]).toMatchObject({ severity: "info", ruleId: "uart-unassigned" });
    expect((await edit(1, rx)).issues).toEqual([]);
    await call("change_diagram_history", { diagramId, expectedRevision: 2, direction: "undo", requestId: "uart-undo" });
    expect((await validate(3)).issues).toEqual(initial.issues);
    await call("change_diagram_history", { diagramId, expectedRevision: 3, direction: "redo", requestId: "uart-redo" });
    await session.client.close();
    await session.server.close();
    session = await open();
    const saved = await call("read_wiring_diagram", { diagramId });
    expect(saved.spec.boards[0]).toMatchObject({ ...spec.boards[0], uartRoles: rx });
    expect(saved.spec.boards[0].pins).toBeUndefined();
    expect((await validate(4)).issues).toEqual([]);
    expect((await edit(4, { GPIO17: "uart_tx" })).issues[0].ruleId).toBe("uart-crossover");
    expect((await edit(5, {})).issues).toEqual(initial.issues);
  } finally {
    await Promise.allSettled([session.client.close(), session.server.close()]);
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});
