import { beforeAll, expect, it } from "vitest";
import { PART_ICONS, PART_ICON_IDS, getPartIcon, getPartCategoryIcon, getStandardPartIcon, registerComponent,
  registerBoardDatabaseEntry, normalizeWiringSpec, boardToLibrarySpec, SavedLibraryItemSchema, PersistedDiagramStateSchema,
  BoardSpecSchema, updateBoardInSpec, addBoardToSpec, validatePartCatalog, type WiringSpecInput } from "../index.js";
import { moduleExample } from "../parts/examples/module.example.js";

const customPath = "M1 12h22 M12 1v22";
beforeAll(() => {
  registerComponent({ kind: "icon-sensor", label: "Registered sensor", category: "sensor", defaultPins: { left: ["P"] } });
  registerComponent({ kind: "icon-own", label: "Own icon", category: "sensor", icon: { paths: [customPath] } });
  registerBoardDatabaseEntry({ ...moduleExample.boards![0]!, id: "icons/model", spec: { name: "Icon model", kind: "icon-own", pins: { left: ["P"] } },
    definition: { icon: { paths: ["M2 2h20v20H2z"] } } });
  registerBoardDatabaseEntry({ ...moduleExample.boards![0]!, id: "icons/dynamic", spec: { name: "Dynamic model", kind: "icon-own", pins: { left: ["P"] }, props: { polarity: "PNP" } },
    definition: { icon: board => PART_ICONS[board.props?.polarity === "PNP" ? "transistor-pnp" : "transistor"] } });
});
const circuit = (iconId?: string): WiringSpecInput => ({ id: "icons", title: "Presentation metadata", boards: [
  { id: "part", kind: "module", name: "Custom board", iconId, pins: { left: ["A", "B"] } },
], wires: [] });

it("gives every approved family a distinct standard glyph and uses type defaults without a UI kind switch", () => {
  expect(new Set(PART_ICON_IDS.map(id => PART_ICONS[id].paths.join(" "))).size).toBe(PART_ICON_IDS.length);
  for (const id of PART_ICON_IDS.filter(id => id !== "connector" && id !== "transistor-pnp")) {
    expect(getPartIcon({ kind: id })).toBe(PART_ICONS[id]);
  }
  expect(validatePartCatalog()).toEqual([]);
});
it("inherits icons for new registered categories and preserves developer and model-specific artwork", () => {
  expect(getPartIcon({ kind: "icon-sensor" })).toBe(PART_ICONS.sensor);
  expect(getPartCategoryIcon("connector")).toBe(PART_ICONS.connector);
  expect(getPartIcon({ kind: "icon-own" }).paths).toEqual([customPath]);
  expect(getPartIcon({ template: "icons/model" }).paths).toEqual(["M2 2h20v20H2z"]);
  expect(getPartIcon({ template: "icons/model", iconId: "display" })).toBe(PART_ICONS.display);
  expect(getPartIcon({ kind: "unregistered-future-family" })).toBe(PART_ICONS.module);
});
it("matches NPN and PNP polarity without making the UI know about transistor variants", () => {
  expect(getPartIcon({ kind: "transistor" })).toBe(PART_ICONS.transistor);
  expect(getPartIcon({ kind: "transistor", props: { polarity: "PNP" } })).toBe(PART_ICONS["transistor-pnp"]);
  expect(getPartIcon({ kind: "transistor", props: { polarity: "pnp" } })).toBe(PART_ICONS["transistor-pnp"]);
  expect(getPartIcon({ kind: "transistor", props: { polarity: "PNP" }, iconId: "module" })).toBe(PART_ICONS.module);
});
it("supplies model defaults to dynamic icons even when callers leave optional props undefined", () => {
  expect(getPartIcon({ template: "icons/dynamic", props: undefined })).toBe(PART_ICONS["transistor-pnp"]);
  expect(getPartIcon({ template: "icons/dynamic", props: { polarity: "NPN" } })).toBe(PART_ICONS.transistor);
});
it("uses a manufacturer's type when a template-only saved spec has the schema's default module kind", () => {
  const saved = SavedLibraryItemSchema.parse({ id: "uno", label: "Uno", savedAt: "2026-12-08T00:00:00Z", spec: { template: "arduino/uno-r3" } });
  expect(saved.spec.kind).toBe("module");
  expect(getPartIcon(saved.spec)).toBe(PART_ICONS.mcu);
  expect(getPartIcon({ ...saved.spec, iconId: "sensor" })).toBe(PART_ICONS.sensor);
});
it("keeps chosen icons through normalization, library round trips and persisted diagram JSON", () => {
  const spec = circuit("sensor"), board = normalizeWiringSpec(spec).boards[0]!;
  expect(board.iconId).toBe("sensor"); expect(getPartIcon(board)).toBe(PART_ICONS.sensor);
  const item = SavedLibraryItemSchema.parse(JSON.parse(JSON.stringify({ id: "custom", label: board.name,
    savedAt: "2026-12-08T00:00:00Z", spec: boardToLibrarySpec(board) })));
  const restored = normalizeWiringSpec({ title: "Reused custom", boards: [{ ...item.spec, id: "copy" }], wires: [] });
  expect(restored.boards[0]!.iconId).toBe("sensor"); expect(restored.boards[0]!.kind).toBe("module");
  const state = PersistedDiagramStateSchema.parse({ wiredKeys: [], colorOverrides: {}, specOverride: spec });
  expect(state.specOverride!.boards[0]!.iconId).toBe("sensor");
});
it("can change, duplicate and reset a presentation override without changing electrical metadata", () => {
  const original = circuit(), selected = updateBoardInSpec(original, "part", { iconId: "psu" });
  expect(selected.boards[0]).toEqual({ ...original.boards[0], iconId: "psu" });
  const copy = addBoardToSpec(selected, { ...boardToLibrarySpec(normalizeWiringSpec(selected).boards[0]!), name: "Copy" });
  expect(copy.spec.boards.at(-1)!.iconId).toBe("psu");
  const reset = updateBoardInSpec(selected, "part", { iconId: null });
  expect(reset.boards[0]!.iconId).toBeUndefined();
  expect(getPartIcon(normalizeWiringSpec(reset).boards[0]!)).toBe(PART_ICONS.module);
});
it("preserves future icon IDs while using a safe type fallback and ignoring inherited object keys", () => {
  const board = normalizeWiringSpec(circuit("future-icon")).boards[0]!;
  expect(boardToLibrarySpec(board).iconId).toBe("future-icon");
  expect(getPartIcon(board)).toBe(PART_ICONS.module);
  expect(getPartIcon({ kind: "sensor", iconId: "future-icon" })).toBe(PART_ICONS.sensor);
  expect(getStandardPartIcon("constructor")).toBeUndefined();
});
it.each(["<svg onload=alert(1)>", "javascript:alert(1)", "https://icons.invalid/image.svg", "", "a".repeat(65)])("rejects non-token icon metadata: %s", iconId => {
  expect(BoardSpecSchema.safeParse({ id: "part", iconId }).success).toBe(false);
});
