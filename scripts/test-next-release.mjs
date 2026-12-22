// Exercise the actual installed launcher with a separately built next patch.
// The second build, release metadata and simulated GitHub feed are disposable.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkVersions, prepareRelease } from "./release-version.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const { version } = await checkVersions(root, { built: true });
const next = version.replace(/\d+$/, patch => String(BigInt(patch) + 1n));
const npm = process.env.npm_execpath;
assert.ok(npm, "Run with npm run test:upgrade after npm run test:distribution");
await fs.access(path.join(root, ".local-artifacts/release", "jumperbench-" + version + ".tgz"));

const scratch = await fs.mkdtemp(path.join(os.tmpdir(), "jb-upgrade-"));
try {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" });
  for (const filename of tracked.split("\0").filter(Boolean)) {
    const dest = path.join(scratch, filename);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(path.join(root, filename), dest);
  }
  const changelog = path.join(scratch, "CHANGELOG.md");
  await fs.writeFile(changelog, `## [${next}] - Unreleased\n\nDisposable upgrade test only.\n\n` + await fs.readFile(changelog, "utf8"));
  await prepareRelease(scratch, next);
  console.log("Testing two builds: v" + version + " -> v" + next + " -> v" + version);
  const run = (...args) => execFileSync(process.execPath, [npm, ...args], {
    cwd: scratch, stdio: "inherit", windowsHide: true, env: { ...process.env, INIT_CWD: scratch },
  });
  run("ci", "--prefer-offline", "--no-audit", "--no-fund");
  run("run", "build");
  run("run", "release:pack");
  execFileSync(process.execPath, [path.join(root, "scripts/test-packaged-updates.mjs"), scratch],
    { cwd: root, stdio: "inherit", windowsHide: true });
  assert.equal((await checkVersions(root, { built: true })).version, version);
} finally {
  await fs.rm(scratch, { recursive: true, force: true, maxRetries: 5 });
}
