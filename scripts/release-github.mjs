// Only the manually dispatched release job gets a token with contents:write.
// Keep publication independent of installed npm packages and build scripts.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkVersions } from "./release-version.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const repo = "Avaxerrr/jumperbench";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const stable = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;

export function releaseNotes(changelog, version, publish = false) {
  assert.match(version, stable);
  const entries = changelog.replaceAll("\r\n", "\n").split(/^## /m).slice(1);
  const heading = "[" + version + "] - ";
  assert.ok(entries[0]?.startsWith(heading) && entries.filter(s => s.startsWith(heading)).length === 1,
    "The first changelog entry must uniquely identify v" + version);
  const [title, ...lines] = entries[0].split("\n");
  const date = title.slice(heading.length);
  if (publish || date !== "Unreleased") {
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/, "Stamp the release date in CHANGELOG.md before publishing");
    const now = new Date().toISOString().slice(0, 10);
    assert.ok(new Date(date).toISOString().startsWith(date) && date <= now, "Invalid or future release date");
  }
  const body = lines.join("\n").trim();
  assert.match(body, /^- \S/m, "Write release notes before publishing");
  const link = "https://github.com/" + repo + "/blob/v" + version + "/";
  return body.replace(/\]\((docs\/[^)]+)\)/g, "](" + link + "$1)") + "\n";
}

export function checkDispatch(env, version) {
  assert.equal(env.GITHUB_EVENT_NAME, "workflow_dispatch");
  assert.equal(env.GITHUB_REPOSITORY?.toLowerCase(), repo.toLowerCase());
  assert.equal(env.GITHUB_REF, "refs/heads/main", "Dispatch the release workflow from main");
  assert.match(env.GITHUB_SHA, /^[a-f0-9]{40}$/);
  assert.ok(["verify", "draft", "publish"].includes(env.RELEASE_MODE));
  assert.equal(env.RELEASE_VERSION, version, "Requested version differs from package metadata");
}

export async function readAssets(dir, version) {
  assert.match(version, stable);
  const assets = [];
  for (const name of ["jumperbench-" + version + ".tgz", "jumperbench-" + version + ".zip", "SHA256SUMS"]) {
    const bytes = await fs.readFile(path.join(dir, name));
    assert.ok(bytes.length > 0, "Empty asset " + name);
    if (name.endsWith(".zip")) assert.ok(bytes.length <= 64 * 1024 * 1024, "ZIP exceeds updater limit");
    if (name === "SHA256SUMS") {
      const expected = assets.map(a => a.digest + "  " + a.name + "\n").join("");
      assert.equal(bytes.toString(), expected, "Checksums differ from tested packages");
    }
    assets.push({ name, bytes, digest: sha256(bytes) });
  }
  return assets;
}

function newer(version, previous) {
  const a = version.split(".").map(Number), b = previous.split(".").map(Number);
  const i = a.findIndex((v, index) => v !== b[index]);
  return i >= 0 && a[i] > b[i];
}

export async function createRelease({ mode, version, sha, notes, assets, token }, request = fetch) {
  assert.ok(mode === "draft" || mode === "publish", "Explicit release mode required");
  assert.ok(token, "GitHub release token missing");
  assert.match(version, stable);
  const tag = "v" + version;
  const api = async (route, method = "GET", data, allowMissing = false) => {
    const upload = Buffer.isBuffer(data);
    const host = upload ? "uploads.github.com" : "api.github.com";
    const res = await request("https://" + host + "/repos/" + repo + route, {
      method, redirect: "error", signal: AbortSignal.timeout(120000),
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json",
        "Content-Type": upload ? "application/octet-stream" : "application/json" },
      body: upload ? data : JSON.stringify(data),
    });
    if (allowMissing && res.status === 404) return null;
    if (!res.ok) throw Error(method + " " + route + " failed (" + res.status + ")");
    return res.json();
  };
  const checkTarget = async () => {
    assert.equal((await api("/git/ref/heads/main")).object.sha, sha, "main moved during the release");
    assert.equal(await api("/git/ref/tags/" + tag, "GET", undefined, true), null, "Tag already exists");
  };
  await checkTarget();
  for (let page = 1; ; page++) {
    const releases = await api("/releases?per_page=100&page=" + page);
    for (const r of releases) {
      assert.notEqual(r.tag_name, tag, "Release or draft already exists");
      const prior = r.tag_name.replace(/^v/, "");
      if (!r.draft && !r.prerelease && stable.test(prior)) {
        assert.ok(newer(version, prior), "A newer stable release already exists");
      }
    }
    if (releases.length < 100) break;
  }

  // The tag does not exist during review. Pin guide links to the tested source.
  const body = mode === "draft"
    ? notes.replaceAll("https://github.com/" + repo + "/blob/" + tag + "/docs/",
        "https://github.com/" + repo + "/blob/" + sha + "/docs/")
    : notes;
  const draft = await api("/releases", "POST", {
    tag_name: tag, target_commitish: sha, name: "JumperBench " + tag, body, draft: true, prerelease: false,
  });
  assert.ok(draft.draft && Number.isSafeInteger(draft.id) && draft.tag_name === tag);
  const route = "/releases/" + draft.id;
  console.log("Created draft for " + tag + ". If verification fails, review this draft before retrying.");
  for (const asset of assets) {
    await api(route + "/assets?name=" + encodeURIComponent(asset.name), "POST", asset.bytes);
  }
  const uploaded = await api(route);
  assert.ok(uploaded.draft && !uploaded.prerelease && uploaded.tag_name === tag && uploaded.target_commitish === sha);
  assert.equal(uploaded.body?.replaceAll("\r\n", "\n").trim(), body.trim(), "Uploaded notes differ");
  assert.equal(uploaded.assets.length, assets.length);
  for (const asset of assets) {
    const remote = uploaded.assets.find(a => a.name === asset.name);
    assert.ok(remote?.state === "uploaded" && remote.size === asset.bytes.length &&
      remote.digest === "sha256:" + asset.digest, "Missing or mismatched upload digest for " + asset.name);
  }
  await checkTarget();
  if (mode === "draft") {
    console.log("Verified draft " + uploaded.html_url + ". Review it before publishing.");
    return;
  }
  const published = await api(route, "PATCH", { draft: false, make_latest: "true" });
  assert.ok(!published.draft && !published.prerelease && published.tag_name === tag);
  console.log("Published " + published.html_url);
}

async function main(command) {
  assert.ok(["preflight", "prepare", "draft", "publish"].includes(command));
  const { version } = await checkVersions(root, { built: command === "prepare" });
  const env = process.env;
  if (command !== "prepare") checkDispatch(env, version);
  if (command === "publish" || command === "draft") assert.equal(env.RELEASE_MODE, command);
  const notes = releaseNotes(await fs.readFile(path.join(root, "CHANGELOG.md"), "utf8"), version,
    command !== "prepare" && env.RELEASE_MODE === "publish");
  if (command === "preflight") return;
  const dir = path.join(root, ".local-artifacts", "release");
  const assets = await readAssets(dir, version);
  const file = path.join(dir, "notes.md");
  if (command === "prepare") {
    await fs.writeFile(file, notes);
    console.log("Verified release files and notes for v" + version);
    return;
  }
  assert.equal(await fs.readFile(file, "utf8"), notes, "Release notes differ from the reviewed commit");
  await createRelease({ mode: command, version, sha: env.GITHUB_SHA, notes, assets, token: env.GITHUB_TOKEN });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv[2]);
}
