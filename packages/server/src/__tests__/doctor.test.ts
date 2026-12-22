import { expect, it } from "vitest";
import { checkCadInstallation } from "../updateCommands.js";

it("confirms a CAD solid with the expected volume", async () => {
  const ok = await checkCadInstallation(async (_cwd, request, worker) => {
    expect(worker).toBe("worker");
    expect(request).toEqual({ action: "validate", board: { width: 10, depth: 20, thickness: 1.5 }, bodies: [] });
    return JSON.stringify({ valid: true, bodies: [{ id: "perfboard", solids: 1, volume: 300 }] });
  });
  expect(ok).toContain("CAD ready");
});

it("reports unavailable optional solids without breaking the base installation", async () => {
  for (const probe of [
    async () => { throw Error("Python missing"); },
    async () => JSON.stringify({ valid: true, bodies: [{ id: "perfboard", solids: 1, volume: 0 }] }),
    async () => "unexpected worker result",
  ]) {
    expect(await checkCadInstallation(probe)).toMatch(/unavailable.*JUMPERBENCH_CAD_PYTHON/);
  }
});
