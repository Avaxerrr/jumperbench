/** Validate the entire registered catalog's explicit power support after build:core.
 * --write-docs refreshes the public inventory. --output writes an optional JSON report.
 * No hardware is accessed and reference entries never acquire invented current data.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAllComponentTemplates, getBoardDatabaseEntry, getPartDefinition, getPartPowerSupport, normalizeWiringSpec } from "../packages/core/dist/index.js";

const root = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const args = process.argv.slice(2), allowed = new Set(["--write-docs", "--output"]);
for (let i = 0; i < args.length; i++) { assert.ok(allowed.has(args[i]), "Usage: validate-power-coverage.mjs [--write-docs] [--output report.json]"); if (args[i] === "--output") assert.ok(args[++i], "--output requires a path"); }
const rows = getAllComponentTemplates().map(entry => {
  const board = normalizeWiringSpec({ title: "Catalog power validation", boards: [{ catalogId: entry.templateId, id: "validation" }] }).boards[0];
  const support = getPartPowerSupport(board), database = getBoardDatabaseEntry(board.template);
  assert.ok(["modeled", "estimated", "reference", "unknown"].includes(support.status), entry.templateId);
  assert.ok(support.label && support.detail && Array.isArray(support.sources), entry.templateId);
  if (["reference", "unknown"].includes(support.status)) assert.equal(support.complete, false, entry.templateId);
  if (board.powerProfile?.evidence?.basis === "measured") assert.ok(board.powerProfile.evidence.source?.trim(), "Measured data requires a traceable measurement source.");
  const { label: supportLabel, ...supportData } = support;
  return { catalogId: entry.templateId, label: entry.label, supportLabel, category: entry.category, template: board.template,
    profileKind: board.powerProfile?.kind ?? null, ...supportData, manufacturerReference: entry.datasheetUrl ?? database?.datasheetUrl,
    modelSource: board.template ? `packages/core/src/parts/boards/${board.template.replaceAll("/", "--")}.ts`
      : "packages/core/src/parts/" + (getPartDefinition(board)?.modelSource ?? `${board.kind}/definition.ts`) };
});
// Some revisions keep the original filename when the catalog ID changes.
const boardDir = "packages/core/src/parts/boards";
const files = (await fs.readdir(path.join(root, boardDir))).filter(file => file.endsWith(".ts"));
const alternateNames = rows.filter(row => row.template && !files.includes(path.basename(row.modelSource)));
if (alternateNames.length) {
  const sources = await Promise.all(files.map(async file => ({
    file, text: await fs.readFile(path.join(root, boardDir, file), "utf8"),
  })));
  for (const row of alternateNames) {
    const matches = sources.filter(s => s.text.includes(JSON.stringify(row.template)));
    assert.equal(matches.length, 1, `Expected a unique model source for ${row.template}`);
    row.modelSource = boardDir + "/" + matches[0].file;
  }
}
for (const file of new Set(rows.map(row => row.modelSource))) {
  assert.ok((await fs.stat(path.join(root, file))).isFile(), `Missing model source: ${file}`);
}
const counts = Object.fromEntries(["modeled", "estimated", "reference", "unknown"].map(status => [status, rows.filter(row => row.status === status).length]));
const report = { scope: "Implemented DC/scenario support, not manufacturer certification or measured-hardware validation", entries: rows.length,
  explicitProfiles: rows.filter(row => row.profileKind).length, completeUnderAssumptions: rows.filter(row => row.complete).length, counts, rows };
const output = args.indexOf("--output");
if (output >= 0) await fs.writeFile(path.resolve(args[output + 1]), JSON.stringify(report, null, 2));
if (args.includes("--write-docs")) {
  const escape = text => String(text).replaceAll("|", "\\|").replaceAll("\n", " ");
  const lines = ["# Catalog power coverage", "", "Generated from the registered catalog by `node scripts/validate-power-coverage.mjs --write-docs` after `npm run build:core`.", "",
    `The catalog contains **${rows.length} entries**, including **${report.explicitProfiles} explicit power-profile defaults**. Every entry has a support classification. Unknown consumption stays visible. The counts describe model coverage only.`, "",
    "| Support | Entries | Meaning |", "| --- | ---: | --- |",
    `| DC modeled | ${counts.modeled} | An implemented component/source/path model uses its configured parameters. |`,
    `| Estimated | ${counts.estimated} | Configured or legacy scenario assumptions; inspect conditions and incomplete ports. |`,
    `| Wiring reference | ${counts.reference} | Pinout/passive contacts without a complete consumption model. |`,
    `| Unknown | ${counts.unknown} | Consumption data is not supplied, including explicitly unknown rail allocations. |`, "",
    "`Complete` below means the declared power scope is implemented under its assumptions. It does not establish physical tolerances, safe current capacity, firmware behavior or a successful bench measurement. A manufacturer reference may document only the pinout; it does not automatically verify consumption.", "",
    "## Selected model data", "",
    "- [Espressif carriers](espressif-board-power.md) and [other MCU/SBC assemblies](mcu-sbc-board-power.md) have authored input, conversion and exposed output paths. Own consumption and safe output capacity remain unknown where no matching assembly data exists.",
    "- [Peripheral models](peripheral-power-models.md) distinguish known chip contributions, selected current scenarios and unknown carrier overhead. [VIN/signal domains](peripheral-vin-domains.md) retain separate output and host-bus restrictions; SCD41 has separately sourced3.3V/5V scenarios.",
    "- [Passive DC models](passive-dc-models.md) use configured resistance, diode or winding calculations without claiming optical, magnetic, transient or thermal device characterization.",
    "- Pololu D24V5F5 and D36V6ALV use [manufacturer specifications](https://www.pololu.com/product/2843/specs) and the [adjustable-board guide](https://www.pololu.com/product/3798). Fixed efficiency, output resistance and conservative headroom are explicit editable estimates; advertised current capability depends on voltage/cooling. The adjustable board's5V software scenario is not a factory trimmer setting.",
    "- [PowerBoost1000 Basic](https://www.adafruit.com/product/2030) models enabled5.2V conversion and its stated5mA enabled/indicator quiescent current. Conversion-path efficiency is configured separately. Charging and EN/LBO transfer are not implied.",
    "- [TI LM1117](https://www.ti.com/lit/ds/symlink/lm1117.pdf) uses a linear-current model with typical5mA quiescent draw and1.2V configured headroom. Package/PCB thermal conditions still determine achievable current.",
    "- Bare MAX-M10S and MAX-F10S scenarios use separately tabulated VCC/V_IO currents from [u-blox M10 R08](https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf) and [F10 R03](https://content.u-blox.com/sites/default/files/documents/MAX-F10S_DataSheet_UBXDOC-963802114-12732.pdf). Their3.0V/25°C typical figures are approximations in the selected3.3V integration scenario, not maximum/startup ratings. Backup/current switching remains unknown.",
    "- [ICM-42688-P DS-000347 rev1.6](https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf) reports combined typical mode currents at1.8V. Both independent rail currents remain unknown because the table does not provide a verified split or peak maximum.",
    "- Generic sensor/display entries with older current figures carry them forward as explicitly estimated scenarios. This does not promote chip data into an exact breakout-board rating. Generic buck/boost/SOC starters are synthetic user-configured examples.", "",
    "See [electrical power profiles](electrical-power-profiles.md) for applicability, interpretation and numerical limits.", "",
    "## Complete catalog inventory", "", "| Component | Support | Declared profile | Complete | Reference / model source |", "| --- | --- | --- | --- | --- |"];
  for (const row of rows) {
    const source = row.sources.find(source => /^https?:\/\//.test(source)) ?? row.manufacturerReference;
    const ref = source ? `[Reference](${source})` : `[Configured model](../${row.modelSource})`;
    lines.push(`| ${escape(row.label)} | ${escape(row.supportLabel)} | ${row.profileKind ?? "Existing / none"} | ${row.complete ? "Under assumptions" : "Incomplete"} | ${ref} |`);
  }
  await fs.writeFile(path.join(root, "docs/catalog-power-coverage.md"), lines.join("\n") + "\n");
}
console.log(JSON.stringify({ entries: report.entries, explicitProfiles: report.explicitProfiles, completeUnderAssumptions: report.completeUnderAssumptions, counts, passed: true }));
