import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkDispatch, createRelease, readAssets, releaseNotes } from "../release-github.mjs";

const version = "0.4.0", sha = "b".repeat(40);
const changelog = "## [0.4.0] - Unreleased\n\n- Read [this](docs/example.md)\n\n## [0.3.0] - Unreleased\n- Old";
const digest = buf => createHash("sha256").update(buf).digest("hex");

describe("GitHub Release preparation", () => {
  it("requires the right version, main and a manual dispatch", () => {
    const env = { GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REPOSITORY: "Avaxerrr/jumperbench",
      GITHUB_REF: "refs/heads/main", GITHUB_SHA: sha, RELEASE_MODE: "verify", RELEASE_VERSION: version };
    for (const mode of ["verify", "draft", "publish"]) checkDispatch({ ...env, RELEASE_MODE: mode }, version);
    for (const change of [{ GITHUB_EVENT_NAME: "push" }, { RELEASE_MODE: "preview" }, { GITHUB_REF: "refs/heads/dev" },
      { GITHUB_REPOSITORY: "fork/jumperbench" }, { RELEASE_VERSION: "0.4.1" }]) {
      expect(() => checkDispatch({ ...env, ...change }, version)).toThrow();
    }
  });

  it("includes only current notes, makes links portable and requires a valid date to publish", () => {
    expect(releaseNotes(changelog, version)).toEqual("- Read [this](https://github.com/Avaxerrr/jumperbench/blob/v0.4.0/docs/example.md)\n");
    expect(() => releaseNotes(changelog, "0.3.0")).toThrow();
    expect(() => releaseNotes(changelog + "\n" + changelog, version)).toThrow();
    expect(() => releaseNotes(changelog, version, true)).toThrow();
    expect(() => releaseNotes(changelog.replace("Unreleased", "2024-02-31"), version, true)).toThrow();
    expect(releaseNotes(changelog.replace("Unreleased", "2024-02-29"), version, true)).toContain("Read");
  });

  it("rejects a changed candidate before any uploads", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "jb-release-"));
    try {
      const files = ["jumperbench-0.4.0.tgz", "jumperbench-0.4.0.zip"];
      for (const file of files) await fs.writeFile(path.join(dir, file), file);
      await fs.writeFile(path.join(dir, "SHA256SUMS"), files.map(f => digest(f) + "  " + f + "\n").join(""));
      expect(await readAssets(dir, version)).toHaveLength(3);
      await fs.writeFile(path.join(dir, files[1]), "other");
      await expect(readAssets(dir, version)).rejects.toThrow(/Checksums/);
    } finally { await fs.rm(dir, { recursive: true, force: true }); }
  });
});

// Fake GitHub at the HTTP boundary. No real token, repository or upload.
function fixture(failure) {
  const changes = [], uploaded = [];
  let draft, checks = 0;
  const request = async (url, options) => {
    const { pathname, searchParams, hostname } = new URL(url);
    const method = options.method;
    if (method !== "GET") changes.push(method);
    if (pathname.endsWith("/git/ref/heads/main")) {
      checks++;
      return Response.json({ object: { sha: failure === "moved" && checks > 1 ? "new" : sha } });
    }
    if (pathname.endsWith("/git/ref/tags/v0.4.0"))
      return Response.json({}, { status: failure === "tag" ? 200 : 404 });
    if (pathname.endsWith("/releases") && method === "GET") {
      if (failure === "draft") return Response.json([{ tag_name: "v0.4.0", draft: true }]);
      return Response.json([{ tag_name: failure === "downgrade" ? "v0.5.0" : "v0.3.0" }]);
    }
    if (pathname.endsWith("/releases") && method === "POST") {
      draft = { ...JSON.parse(options.body), id: 23 };
      expect(draft).toMatchObject({ draft: true, target_commitish: sha, tag_name: "v0.4.0" });
      return Response.json(draft);
    }
    if (pathname.endsWith("/23/assets")) {
      expect(hostname).toEqual("uploads.github.com");
      if (failure === "upload") return new Response(null, { status: 500 });
      const name = searchParams.get("name");
      uploaded.push({ name, size: options.body.length, state: "uploaded",
        digest: failure === "digest" && name.endsWith(".zip") ? "bad" : "sha256:" + digest(options.body) });
      return Response.json(uploaded.at(-1));
    }
    if (pathname.endsWith("/releases/23") && method === "GET") return Response.json({
      ...draft, body: failure === "notes" ? "Changed" : draft.body, assets: uploaded, html_url: "fixture",
    });
    if (pathname.endsWith("/releases/23") && method === "PATCH") {
      expect(JSON.parse(options.body)).toEqual({ draft: false, make_latest: "true" });
      return Response.json({ ...draft, draft: false, html_url: "fixture" });
    }
    throw Error("Unexpected request " + pathname);
  };
  const assets = ["jumperbench-0.4.0.tgz", "jumperbench-0.4.0.zip", "SHA256SUMS"]
    .map(name => ({ name, bytes: Buffer.from(name), digest: digest(name) }));
  return {
    changes, draft: () => draft,
    run: mode => createRelease({ mode, version, sha, notes: releaseNotes(changelog, version), assets, token: "fixture" }, request),
  };
}

it("publishes only after the three uploads have been verified", async () => {
  const f = fixture();
  await f.run("publish");
  expect(f.changes).toEqual(["POST", "POST", "POST", "POST", "PATCH"]);
});
it("leaves a verified draft with working guide links and no publication request", async () => {
  const f = fixture();
  await f.run("draft");
  expect(f.changes).toEqual(["POST", "POST", "POST", "POST"]);
  expect(f.draft().body).toContain("/blob/" + sha + "/docs/example.md");
});

it.each([undefined, "verify", "unknown"])("refuses to write for mode %s", async mode => {
  const f = fixture();
  await expect(f.run(mode)).rejects.toThrow(/mode/);
  expect(f.changes).toEqual([]);
});

describe.each(["draft", "publish"])("%s safeguards", mode => {
  it.each(["tag", "draft", "downgrade", "moved", "upload", "digest", "notes"])("stops on %s", async failure => {
    const f = fixture(failure);
    await expect(f.run(mode)).rejects.toThrow();
    expect(f.changes).not.toContain("PATCH");
    if (["tag", "draft", "downgrade"].includes(failure)) expect(f.changes).toEqual([]);
  });
});
