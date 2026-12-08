import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEPENDENCIES = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const scriptRoot = fileURLToPath(new URL("../", import.meta.url));
const readJson = async filename => JSON.parse(await fs.readFile(filename, "utf8"));

function validateVersion(version) {
  assert.ok(typeof version === "string" && STABLE_VERSION.test(version), "Use a stable Semantic Version: X.Y.Z (no v prefix)");
}

async function manifests(root) {
  const entries = [{ directory: "", file: "package.json", value: await readJson(path.join(root, "package.json")) }];
  const workspaces = entries[0].value.workspaces;
  assert.ok(Array.isArray(workspaces) && workspaces.length, "Expected a workspace package list");
  for (const pattern of workspaces) {
    assert.ok(!pattern.includes("..") && !path.isAbsolute(pattern), "Workspaces must stay within the repository");
    let directories;
    if (pattern.endsWith("/*")) {
      const base = pattern.slice(0, -2);
      assert.ok(!base.includes("*"), "Unsupported workspace glob");
      directories = (await fs.readdir(path.join(root, base), { withFileTypes: true }))
        .filter(entry => entry.isDirectory()).map(entry => `${base}/${entry.name}`);
    } else {
      assert.ok(!pattern.includes("*"), "Unsupported workspace glob"); directories = [pattern];
    }
    for (const directory of directories.sort()) {
      const file = `${directory}/package.json`;
      try { entries.push({ directory, file, value: await readJson(path.join(root, file)) }); }
      catch (error) { if (error.code !== "ENOENT" || !pattern.endsWith("/*")) throw error; }
    }
  }
  const names = entries.map(entry => entry.value.name);
  assert.ok(names.every(name => typeof name === "string") && new Set(names).size === names.length, "Package names must be present and unique");
  return entries;
}

function checkMetadata(entries, lock, version) {
  validateVersion(version);
  assert.ok(lock.lockfileVersion >= 2 && lock.packages, "Expected an npm workspace lockfile");
  assert.equal(lock.version, version, "Lockfile root version differs");
  const names = new Set(entries.map(entry => entry.value.name));
  for (const { directory, file, value } of entries) {
    assert.equal(value.version, version, `${file} version differs`);
    const locked = lock.packages[directory];
    assert.ok(locked, `Missing lockfile workspace: ${directory || "root"}`);
    assert.equal(locked.version, version, `${file} lockfile version differs`);
    for (const field of DEPENDENCIES) {
      for (const [name, range] of Object.entries(value[field] ?? {})) {
        assert.equal(locked[field]?.[name], range, `${file} lockfile ${field}.${name} differs`);
        if (names.has(name)) assert.equal(range, `^${version}`, `${file} internal dependency ${name} differs`);
      }
    }
  }
}

/** Checks source metadata; --built additionally verifies the packaged viewer. */
export async function checkVersions(root, { built = false } = {}) {
  const entries = await manifests(root), lock = await readJson(path.join(root, "package-lock.json"));
  const version = entries[0].value.version;
  checkMetadata(entries, lock, version);
  if (built) {
    for (const file of ["packages/ui/dist/index.html", "packages/server/assets/viewer.html"]) {
      const html = await fs.readFile(path.join(root, file), "utf8");
      assert.equal(/<meta name="jumperbench-version" content="([^"]+)"/.exec(html)?.[1], version, `${file} version differs`);
      assert.match(html, /<meta name="jumperbench-build" content="[a-f0-9]+"/, `${file} is missing its automatic build identifier`);
    }
  }
  return { version, packages: entries.length };
}

/** Updates package metadata only: circuit/storage/firmware versions stay separate. */
export async function prepareRelease(root, version) {
  validateVersion(version);
  const entries = await manifests(root), lock = await readJson(path.join(root, "package-lock.json"));
  assert.ok(lock.lockfileVersion >= 2 && lock.packages, "Expected an npm workspace lockfile");
  const changelog = await fs.readFile(path.join(root, "CHANGELOG.md"), "utf8");
  assert.ok(changelog.split(/\r?\n/).some(line => line.startsWith(`## [${version}]`) && /^(?:\s|$)/.test(line.slice(`## [${version}]`.length))),
    `Add release notes for ${version} to CHANGELOG.md before preparing it`);
  for (const entry of entries) {
    validateVersion(entry.value.version);
    const before = entry.value.version.split(".").map(BigInt), after = version.split(".").map(BigInt);
    const firstDifference = before.findIndex((part, index) => part !== after[index]);
    assert.ok(firstDifference < 0 || after[firstDifference] > before[firstDifference], "Release preparation cannot downgrade a package");
    assert.ok(lock.packages[entry.directory], `Missing lockfile workspace: ${entry.directory || "root"}`);
  }
  const names = new Set(entries.map(entry => entry.value.name));
  for (const entry of entries) {
    entry.value.version = version;
    const locked = lock.packages[entry.directory];
    locked.version = version;
    for (const field of DEPENDENCIES) {
      for (const name of Object.keys(entry.value[field] ?? {})) {
        if (!names.has(name)) continue;
        entry.value[field][name] = `^${version}`;
        locked[field] ??= {};
        locked[field][name] = `^${version}`;
      }
    }
  }
  lock.version = version;
  checkMetadata(entries, lock, version);
  const writes = [...entries.map(entry => [entry.file, entry.value]), ["package-lock.json", lock]];
  // Validate the complete transaction before writing; restore written files on I/O failure.
  const originals = new Map(await Promise.all(writes.map(async ([file]) => [file, await fs.readFile(path.join(root, file), "utf8")])));
  const written = [];
  try {
    for (const [file, value] of writes) {
      written.push(file);
      const newline = originals.get(file).includes("\r\n") ? "\r\n" : "\n";
      await fs.writeFile(path.join(root, file), (JSON.stringify(value, null, 2) + "\n").replaceAll("\n", newline));
    }
  } catch (error) {
    await Promise.all(written.map(file => fs.writeFile(path.join(root, file), originals.get(file))));
    throw error;
  }
  return { version, packages: entries.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    let result;
    if (args[0] === "--check" && args.length <= 2 && (!args[1] || args[1] === "--built")) result = await checkVersions(scriptRoot, { built: args[1] === "--built" });
    else {
      assert.equal(args.length, 1, "Usage: release-version.mjs X.Y.Z | --check [--built]");
      result = await prepareRelease(scriptRoot, args[0]);
    }
    console.log(`${args[0] === "--check" ? "Verified" : "Prepared"} ${result.version} across ${result.packages} packages.`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
