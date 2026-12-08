import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const [demo, viewer, packaged] = await Promise.all([
  "packages/ui/demo-dist/index.html", "packages/ui/dist/index.html", "packages/server/assets/viewer.html",
].map(file => readFile(new URL(file, root), "utf8")));

assert.match(demo, /showcase-greenhouse/, "The demo must contain its editable circuit.");
assert.match(demo, /Browser playground/, "The demo must contain its website wrapper.");
assert.match(demo, /jumperbench-build/, "The demo must retain the automatic UI fingerprint.");
assert.doesNotMatch(demo, /(?:src|href)="\/(?:src|assets)\//, "Demo assets must work below a GitHub Pages repository path.");
assert.ok(packaged === viewer, "The server must package the ordinary viewer, not the demo build.");
const brandLogo = (await readFile(new URL("assets/logo.svg", root), "utf8")).trim();
for (const [name, html] of [["demo", demo], ["viewer", viewer], ["packaged viewer", packaged]]) {
  const iconTag = html.match(/<link\b[^>]*rel="icon"[^>]*>/)?.[0];
  const iconUrl = iconTag?.match(/href="([^"]+)"/)?.[1];
  assert.ok(iconUrl?.startsWith("data:image/svg+xml,"), `${name} must embed its favicon.`);
  assert.ok(decodeURIComponent(iconUrl.split(",").slice(1).join(",")) === brandLogo,
    `${name} must use the canonical JumperBench logo as its favicon.`);
}
for (const html of [viewer, packaged]) {
  assert.doesNotMatch(html, /showcase-greenhouse|Browser playground|A little climate control\.|demo-esp32-gy521-tft/,
    "Website-only projects and onboarding must not be bundled into the MCP app.");
}
console.log("Demo output, shared brand favicons, repository-path assets and MCP bundle isolation passed.");
