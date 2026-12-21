// After npm run release:pack, run node scripts/test-packaged-updates.mjs.
// Exercise real npm installation, the CLI, staging and rollback with local release bytes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = async file => JSON.parse(await fs.readFile(file, "utf8"));
const { version } = await read(path.join(root, "packages/server/package.json"));
const release = path.join(root, ".local-artifacts", "release");
const tarball = path.join(release, `jumperbench-${version}.tgz`);
const zip = path.join(release, `jumperbench-${version}.zip`);
const digest = createHash("sha256").update(await fs.readFile(zip)).digest("hex");
await fs.access(tarball);
const base = "0.3.0";
const temp = await fs.mkdtemp(path.join(release, "accept-"));
const home = path.join(temp, "updates");
const data = path.join(temp, "circuits");
const app = path.join(temp, "node_modules", "jumperbench");
const mock = path.join(temp, "github.mjs");
const env = { ...process.env, JUMPERBENCH_UPDATE_DIR: home, JUMPERBENCH_DATA_DIR: data,
  JUMPERBENCH_APP_HTML: "", NODE_PATH: "", NODE_OPTIONS: "" };

try {
  await fs.writeFile(path.join(temp, "package.json"), '{"private":true}');
  const npm = process.env.npm_execpath || (process.platform === "win32" &&
    path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"));
  execFileSync(npm ? process.execPath : "npm", [...(npm ? [npm] : []), "install", "--prefix", temp,
    "--offline", "--no-update-notifier", "--no-audit", "--no-fund", "--ignore-scripts", "--workspaces=false", "--cache", path.join(temp, "cache"),
    tarball], { cwd: temp, env, windowsHide: true, timeout: 120000 });
  const pkg = await read(path.join(app, "package.json"));
  assert.equal(pkg.version, version);
  assert.equal(pkg.jumperbenchLauncher, 1);
  const launcher = path.resolve(app, pkg.bin.jumperbench);
  await fs.mkdir(data);
  const original = '{"version":2,"circuits":{},"deleted":{},"userLibrary":[]}';
  await fs.writeFile(path.join(data, "state.json"), original);

  // Every CLI invocation, including child verification, gets this isolated endpoint.
  // A missing dependency in the packages must not silently resolve from the checkout.
  const guard = path.join(temp, "resolution.mjs");
  await fs.writeFile(guard, `
    const base = new URL("./", import.meta.url).href;
    export async function resolve(specifier, context, next) {
      const result = await next(specifier, context);
      if (result.url.startsWith("file:") && !result.url.startsWith(base))
        throw Error("Unexpected dependency outside the test installation: " + result.url);
      return result;
    }`);
  await fs.writeFile(mock, `
    import { register } from "node:module";
    import { readFile } from "node:fs/promises";
    register("./resolution.mjs", import.meta.url);
    const name = "jumperbench-${version}.zip";
    const repo = "Avaxerrr/jumperbench";
    const tag = "v${version}";
    globalThis.fetch = async url => {
      if (url === "https://api.github.com/repos/" + repo + "/releases/latest")
        return Response.json({ tag_name: tag, draft: false, prerelease: false, body: "Local release fixture",
          assets: [{ name, digest: "sha256:${digest}" }] });
      if (url === "https://github.com/" + repo + "/releases/download/" + tag + "/" + name)
        return new Response(process.env.JB_TEST_CORRUPT === "1" ? "truncated" : await readFile(${JSON.stringify(zip)}));
      throw Error("Unexpected request in offline fixture");
    };`);
  env.NODE_OPTIONS = "--import=" + pathToFileURL(mock).href;
  const invoke = (args, extra = {}) => execFileSync(process.execPath, [launcher, ...args], {
    cwd: temp, input: "", encoding: "utf8", windowsHide: true, stdio: "pipe", timeout: 120000,
    env: { ...env, ...extra },
  }).trim();
  const verify = expected => assert.equal(invoke(["doctor", "--verify-release"]), expected);
  const fails = (args, message, extra) => assert.throws(() => invoke(args, extra), error =>
    error.status === 1 && message.test(error.stderr));
  verify(version);
  console.log("PASS installed npm tarball offline and verified packaged runtime");

  // Only the temporary installation simulates an older launcher.
  for (const file of ["package.json", "node_modules/@jumperbench/core/package.json"]) {
    const full = path.join(app, file);
    const info = await read(full);
    assert.equal(info.version, version);
    await fs.writeFile(full, JSON.stringify({ ...info, version: base }));
  }
  const viewer = path.join(app, "assets", "viewer.html");
  const html = await fs.readFile(viewer, "utf8");
  await fs.writeFile(viewer, html.replace(`name="jumperbench-version" content="${version}"`,
    `name="jumperbench-version" content="${base}"`));
  verify(base);
  assert.match(invoke(["update", "--check"]), /Local release fixture/);
  fails(["update"], /confirm interactively/);
  fails(["update", "--yes"], /integrity check failed/, { JB_TEST_CORRUPT: "1" });
  verify(base);
  console.log("PASS check-only, missing consent and corrupted download preserve the installed version");

  invoke(["update", "--yes"]);
  verify(version);
  const folder = path.join(home, base);
  assert.deepEqual(await read(path.join(folder, version, "receipt.json")), { version, digest });
  assert.deepEqual(await read(path.join(folder, "selection.json")), { active: version, previous: base });
  assert.equal((await read(path.join(app, "package.json"))).version, base);
  console.log("PASS launcher activated the verified release ZIP on next start");

  fails(["rollback"], /confirm interactively/);
  invoke(["rollback", "--yes"]);
  verify(base);
  assert.deepEqual(await read(path.join(folder, "selection.json")), { active: base, previous: version });
  assert.equal(await fs.readFile(path.join(data, "state.json"), "utf8"), original);
  assert.deepEqual(await fs.readdir(data), ["state.json"]);
  console.log("PASS rollback restored the previous version and preserved circuit data");
} finally {
  await fs.rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
