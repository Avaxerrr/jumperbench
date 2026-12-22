// Produce both distribution formats from the same built runtime. Never publish here.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { zipSync } from "fflate";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = path.join(root, ".local-artifacts/release");
await fs.mkdir(out, { recursive: true });
const stage = await fs.mkdtemp(path.join(out, "stage-"));
const read = async p => JSON.parse(await fs.readFile(path.join(root, p), "utf8"));
const lock = (await read("package-lock.json")).packages;
const pkg = await read("packages/server/package.json");
const { version } = pkg;
const seen = new Set();
const npm = (cwd, ...args) => JSON.parse(execFileSync(process.execPath,
  [process.env.npm_execpath, "pack", "--ignore-scripts", "--json", ...args], { cwd, encoding: "utf8", maxBuffer: 16 << 20 }))[0];

async function workspace(name, target) {
  const source = path.join(root, "packages", name);
  for (const { path: file } of npm(source, "--dry-run").files) {
    if (file.endsWith(".map") || file.includes("__tests__/") || file.includes("__pycache__/")) continue;
    const dest = path.join(target, file);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(path.join(source, file), dest);
  }
}

// npm ci's lockfile and the workspace manifests determine the exact runtime graph.
// Refuse a new platform-specific or nested dependency until packaging is reviewed.
async function include(name) {
  if (seen.has(name)) return;
  seen.add(name);
  const key = "node_modules/" + name;
  const target = path.join(stage, key);
  const data = lock[key];
  if (!data || data.os || data.cpu || data.hasInstallScript || Object.keys(lock).some(k => k.startsWith(key + "/node_modules/")))
    throw Error("Review runtime packaging for " + name);
  if (name === "@jumperbench/core") {
    await workspace("core", target);
    return;
  }
  if (data.link || data.version !== (await read(key + "/package.json")).version)
    throw Error("Expected clean locked dependency " + name);
  await fs.cp(path.join(root, key), target, { recursive: true });
  for (const dep of Object.keys(data.dependencies ?? {})) await include(dep);
  for (const peer of Object.keys(data.peerDependencies ?? {}))
    if (!data.peerDependenciesMeta?.[peer]?.optional) await include(peer);
}

async function contents(folder, files = {}) {
  for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
    const location = path.join(folder, entry.name);
    if (entry.isDirectory()) await contents(location, files);
    else if (entry.isFile()) files[path.relative(stage, location).split(path.sep).join("/")] = new Uint8Array(await fs.readFile(location));
    else throw Error("Unexpected link in runtime " + location);
  }
  return files;
}

try {
  await workspace("server", stage);
  // The MCP Apps SDK requires the client as a peer, even in server-only installs.
  pkg.dependencies["@modelcontextprotocol/client"] = lock["node_modules/@modelcontextprotocol/client"].version;
  for (const name of Object.keys(pkg.dependencies)) {
    await include(name);
    pkg.dependencies[name] = name === "@jumperbench/core" ? version : lock["node_modules/" + name].version;
  }
  delete pkg.scripts;
  Object.assign(pkg, { bundleDependencies: true, engines: { node: ">=20" }, minNodeMajor: 20, jumperbenchLauncher: 1 });
  await fs.writeFile(path.join(stage, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  for (const file of ["LICENSE", "README.md"]) await fs.copyFile(path.join(root, file), path.join(stage, file));
  const packed = npm(stage, "--pack-destination", out);
  if (!packed.bundled?.includes("@jumperbench/core")) throw Error("Core missing from npm distribution.");
  const zip = "jumperbench-" + version + ".zip";
  await fs.writeFile(path.join(out, zip), zipSync(await contents(stage), { level: 6 }));
  const checksums = [];
  for (const file of [packed.filename, zip]) {
    const digest = createHash("sha256").update(await fs.readFile(path.join(out, file))).digest("hex");
    checksums.push(digest + "  " + file);
    console.log(digest, file);
  }
  await fs.writeFile(path.join(out, "SHA256SUMS"), checksums.join("\n") + "\n");
  console.log("Local artifacts only in", out);
} finally {
  await fs.rm(stage, { recursive: true, force: true, maxRetries: 3 });
}
