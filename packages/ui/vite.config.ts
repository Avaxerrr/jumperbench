import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const root = fileURLToPath(new URL(".", import.meta.url));
const logo = readFileSync(path.join(root, "../../assets/logo.svg"), "utf8").trim();
const favicon = `data:image/svg+xml,${encodeURIComponent(logo)}`;
function buildFingerprint(demo: boolean) {
  const hash = createHash("sha256");
  function fingerprint(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const filename = path.join(dir, entry.name);
      if (entry.isDirectory()) fingerprint(filename);
      else if (!filename.includes(`${path.sep}__tests__${path.sep}`)) {
        hash.update(path.relative(root, filename).replaceAll("\\", "/"));
        hash.update(readFileSync(filename));
      }
    }
  }
  fingerprint(path.join(root, "src"));
  fingerprint(path.join(root, "../core/src"));
  if (demo) fingerprint(path.join(root, "demo"));
  hash.update(readFileSync(path.join(root, "../../package-lock.json")));
  hash.update(readFileSync(path.join(root, "package.json")));
  hash.update(readFileSync(path.join(root, "vite.config.ts")));
  hash.update(readFileSync(path.join(root, "index.html")));
  hash.update(logo);
  return hash.digest("hex").slice(0, 12);
}
const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version as string;

export default defineConfig(({ mode }) => {
  const demo = mode === "demo";
  const build = buildFingerprint(demo);
  return {
    root: demo ? path.join(root, "demo") : root,
    base: "./",
    define: {
      __JUMPERBENCH_BUILD__: JSON.stringify(build), __JUMPERBENCH_VERSION__: JSON.stringify(version),
      ...(demo ? { __DEMO_COMMIT__: JSON.stringify(process.env.GITHUB_SHA ?? "") } : {}),
    },
    plugins: [preact(), viteSingleFile(), {
      name: "jumperbench-build",
      transformIndexHtml: () => [
        { tag: "link", attrs: { rel: "icon", type: "image/svg+xml", href: favicon }, injectTo: "head" },
        { tag: "meta", attrs: { name: "jumperbench-build", content: build }, injectTo: "head" },
        { tag: "meta", attrs: { name: "jumperbench-version", content: version }, injectTo: "head" },
      ],
    }],
    build: {
      target: "es2022",
      outDir: path.join(root, demo ? "demo-dist" : "dist"),
      emptyOutDir: true,
      assetsInlineLimit: 100_000_000,
      cssCodeSplit: false,
    },
  };
});
