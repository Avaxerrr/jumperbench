import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { zipSync } from "fflate";
import { afterEach, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { SoftwareUpdates, newer, verifyRuntime } from "../softwareUpdates.js";
import { LiveViewerServer } from "../liveServer.js";
import { DiagramStateStore } from "../store.js";
import { createJumperBenchMcpServer } from "../mcpServer.js";

const dirs: string[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const dir of dirs.splice(0)) await fs.rm(dir, { force: true, recursive: true, maxRetries: 3 });
});

async function setup() {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "jb-releases-"));
  dirs.push(home);
  const version = "0.10.0";
  const zip = Buffer.from(zipSync({ "dist/staged.txt": Buffer.from("staged") }));
  const digest = createHash("sha256").update(zip).digest("hex");
  const release = { tag_name: "v" + version, draft: false, prerelease: false, body: "New features",
    assets: [{ name: "jumperbench-" + version + ".zip", digest: "sha256:" + digest }] };
  const request = vi.fn(async (url: Parameters<typeof fetch>[0]) => String(url).endsWith(".zip")
    ? new Response(zip) : Response.json(release));
  const verify = vi.fn(async (folder: string) => { expect(await fs.readFile(path.join(folder, "dist/staged.txt"), "utf8")).toBe("staged"); });
  const base = "0.9.9";
  const manager = new SoftwareUpdates(base, home, request, verify, base);
  const install = { action: "install" as const, version, digest };
  return { manager, request, release, home, base, install, verify };
}

it("checks only stable versions, caches results for a day and honors notification preferences", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const { manager, request, install, release } = await setup();
  expect(newer("0.10.0", "0.9.9")).toBe(true);
  expect(newer("0.9.4", "0.10.0")).toBe(false);
  expect(await manager.run({ action: "status" })).toMatchObject({ notify: true, available: true, release: { digest: install.digest } });
  expect(await manager.run({ action: "later", version: install.version })).toMatchObject({ notify: false });
  expect((await manager.run({ action: "status" })).notify).toBe(false);
  expect(request).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 86400001);
  expect((await manager.run({ action: "status" })).notify).toBe(true);
  expect(request).toHaveBeenCalledTimes(2);
  await manager.run({ action: "skip", version: install.version });
  expect((await manager.run({ action: "status" })).notify).toBe(false);
  await manager.run({ action: "automatic", enabled: false });
  vi.setSystemTime(Date.now() + 86400001);
  expect((await manager.run({ action: "status" })).automatic).toBe(false);
  expect(request).toHaveBeenCalledTimes(2);
  release.prerelease = true;
  expect((await manager.run({ action: "check" })).warning).toContain("cached");
  request.mockRejectedValueOnce(Error("offline"));
  expect((await manager.run({ action: "check" })).release?.version).toBe(install.version);
  request.mockResolvedValueOnce(new Response(null, { status: 404 }));
  expect((await manager.run({ action: "check" })).release).toBeUndefined();
});

it("stages a verified build, keeps the session running and rolls back offline", async () => {
  const { manager, request, home, base, install, verify } = await setup();
  const store = new DiagramStateStore(path.join(home, "circuits"));
  const saved = await store.openDiagram({ id: "kept", title: "User work", boards: [{ id: "r", kind: "resistor" }], wires: [] });
  expect(await manager.run(install)).toMatchObject({ running: base, next: install.version, previous: base });
  await expect(manager.run(install)).rejects.toThrow("Restart");
  await expect(manager.run({ action: "rollback", version: "0.8.0" })).rejects.toThrow("changed");
  const after = new SoftwareUpdates(base, home, request, verify, install.version);
  request.mockRejectedValue(Error("offline"));
  expect(await after.run({ action: "rollback", version: base })).toMatchObject({ next: base, previous: install.version });
  expect(await store.getSnapshot("kept")).toEqual(saved);
  expect(request).toHaveBeenCalledTimes(2);
});

it("rejects stale or corrupt downloads and incompatible or incomplete packages without advancing the launcher", async () => {
  const { manager, request, home, base, install, verify, release } = await setup();
  await expect(manager.run({ ...install, digest: "0".repeat(64) })).rejects.toThrow("changed");
  request.mockResolvedValueOnce(Response.json(release)).mockResolvedValueOnce(new Response("broken"));
  await expect(manager.run(install)).rejects.toThrow("integrity");
  verify.mockRejectedValueOnce(Error("Missing dependencies"));
  await expect(manager.run(install)).rejects.toThrow("Missing dependencies");
  expect(await manager.selected()).toEqual({ active: base });
  expect(await fs.readdir(manager.folder)).toEqual([]);
  await fs.writeFile(path.join(home, "package.json"), JSON.stringify({
    name: "jumperbench", version: install.version, jumperbenchLauncher: 1, minNodeMajor: 999,
  }));
  await expect(verifyRuntime(home, install.version)).rejects.toThrow("Incompatible");
  await fs.mkdir(path.join(manager.folder, "busy"));
  await expect(manager.run(install)).rejects.toThrow("Another update");
});

it("keeps source checkouts unmanaged and restricts update controls to the viewer", async () => {
  const { home, request, install } = await setup();
  const updates = new SoftwareUpdates(undefined, home, request);
  const live = new LiveViewerServer({ store: new DiagramStateStore(home), updates });
  const url = await live.start();
  const { server } = createJumperBenchMcpServer({ dataDir: home, softwareUpdates: updates });
  const client = new Client({ name: "updates", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([client.connect(a), server.connect(b)]);
    const name = "manage_software_update";
    expect((await client.listTools()).tools.find(t => t.name === name)?._meta?.ui?.visibility).toEqual(["app"]);
    const r = await client.callTool({ name, arguments: { request: { action: "status" } } });
    expect(r.structuredContent).toMatchObject({ automatic: false, managed: false });
    await expect(updates.run(install)).rejects.toThrow("Source checkout");
    const post = (origin: string) => fetch(url + "/api/software", { method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ action: "check" }) });
    expect((await post("https://example.com")).ok).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(await (await post(url)).json()).toMatchObject({ managed: false, release: { version: install.version } });
  } finally { await live.stop(); await client.close(); await server.close(); }
});
