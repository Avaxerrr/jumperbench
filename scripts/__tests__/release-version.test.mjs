import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { checkVersions, prepareRelease } from "../release-version.mjs";

const roots = [];
afterEach(async () => {
  for (const root of roots.splice(0)) {
    if (path.dirname(root) !== path.resolve(os.tmpdir()) || !path.basename(root).startsWith("jumperbench-release-test-")) throw Error("Unexpected test path");
    await fs.rm(root, { recursive: true, force: true });
  }
});
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-release-test-")); roots.push(root);
  const packages = {
    "": { name: "release-workspace", version: "0.1.0", workspaces: ["packages/*"] },
    "packages/core": { name: "@test/core", version: "0.1.0", dependencies: { "external-lib": "^3.1.0" } },
    "packages/ui": { name: "@test/ui", version: "0.1.0", dependencies: { "@test/core": "*" } },
    "packages/server": { name: "test-server", version: "0.1.0", dependencies: { "@test/core": "^0.1.0" } },
  };
  const locked = structuredClone(packages);
  locked["node_modules/external-lib"] = { version: "3.2.0", integrity: "unchanged-external-resolution" };
  const write = async (file, value) => { await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true }); await fs.writeFile(path.join(root, file), typeof value === "string" ? value : JSON.stringify(value)); };
  for (const [directory, value] of Object.entries(packages)) await write(`${directory ? directory + "/" : ""}package.json`, value);
  await write("package-lock.json", { version: "0.1.0", lockfileVersion: 3, packages: locked });
  await write("CHANGELOG.md", "# Changelog\n\n## [0.2.0] - Unreleased\n");
  await write("firmware/manifest.json", { version: "0.1.0", projectSchemaVersion: 1 });
  await write("examples/circuit.json", { version: "1.0", title: "Schema version is separate" });
  return { root, write, read: async file => JSON.parse(await fs.readFile(path.join(root, file), "utf8")) };
}

it("coordinates workspace versions/ranges and lock metadata while preserving external resolutions and schema/firmware versions", async () => {
  const { root, read } = await fixture();
  await prepareRelease(root, "0.2.0");
  expect(await checkVersions(root)).toEqual({ version: "0.2.0", packages: 4 });
  expect((await read("packages/ui/package.json")).dependencies["@test/core"]).toBe("^0.2.0");
  const lock = await read("package-lock.json");
  expect(lock.packages["packages/server"].dependencies["@test/core"]).toBe("^0.2.0");
  expect(lock.packages["node_modules/external-lib"]).toEqual({ version: "3.2.0", integrity: "unchanged-external-resolution" });
  expect(await read("firmware/manifest.json")).toEqual({ version: "0.1.0", projectSchemaVersion: 1 });
  expect((await read("examples/circuit.json")).version).toBe("1.0");
});
it("is idempotent when preparing the same batch again", async () => {
  const { root } = await fixture(); await prepareRelease(root, "0.2.0");
  const before = await fs.readFile(path.join(root, "package-lock.json"), "utf8");
  await prepareRelease(root, "0.2.0");
  expect(await fs.readFile(path.join(root, "package-lock.json"), "utf8")).toBe(before);
});
it.each(["v0.2.0", "00.2.0", "0.2", "0.2.0-rc.1", "0.2.0+build.1"])("rejects unsupported version %s before writing", async version => {
  const { root, read } = await fixture();
  await expect(prepareRelease(root, version)).rejects.toThrow("stable Semantic Version");
  expect((await read("package.json")).version).toBe("0.1.0");
});
it("requires matching release notes and rejects downgrades without changing metadata", async () => {
  const { root, write, read } = await fixture();
  await write("CHANGELOG.md", "# Changelog\n");
  await expect(prepareRelease(root, "0.2.0")).rejects.toThrow("release notes");
  expect((await read("package.json")).version).toBe("0.1.0");
  await write("CHANGELOG.md", "## [0.0.9] - Unreleased\n");
  await expect(prepareRelease(root, "0.0.9")).rejects.toThrow("downgrade");
  expect((await read("package-lock.json")).version).toBe("0.1.0");
});
it("rejects missing lockfile workspaces before changing any package", async () => {
  const { root, read, write } = await fixture();
  const lock = await read("package-lock.json"); delete lock.packages["packages/server"];
  await write("package-lock.json", lock);
  await expect(prepareRelease(root, "0.2.0")).rejects.toThrow("Missing lockfile workspace");
  expect((await read("packages/core/package.json")).version).toBe("0.1.0");
});
it("detects stale built viewers and verifies both packaged HTML versions and fingerprints", async () => {
  const { root, write } = await fixture(); await prepareRelease(root, "0.2.0");
  const html = version => `<meta name="jumperbench-version" content="${version}"><meta name="jumperbench-build" content="abcdef">`;
  await write("packages/ui/dist/index.html", html("0.1.0"));
  await write("packages/server/assets/viewer.html", html("0.2.0"));
  await expect(checkVersions(root, { built: true })).rejects.toThrow("version differs");
  await write("packages/ui/dist/index.html", html("0.2.0"));
  expect((await checkVersions(root, { built: true })).version).toBe("0.2.0");
});
