// @vitest-environment happy-dom
import { render } from "preact";
import { useState } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { PART_ICONS, type BoardSpec } from "@jumperbench/core";
import { PartKindIcon, PartCategoryIcon } from "../Icons.js";
import { PartIconPicker } from "../PartIconPicker.js";
import { AddPartModal } from "../AddPartModal.js";
import { QuickAddPopover } from "../canvas/QuickAddPopover.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => { render(null, root); });
const click = (element: HTMLElement) => act(() => { element.click(); });
const paths = () => [...root.querySelectorAll('g[data-part-icon] path')].map(path => path.getAttribute("d"));
function choose(label: string) {
  click(root.querySelector<HTMLButtonElement>('button[aria-label="Component icon"]')!);
  click([...root.querySelectorAll<HTMLButtonElement>('button[role="option"]')].find(button => button.textContent?.trim() === label)!);
}
it("uses the common 16px component size and the same canonical glyph across kind and category rendering", () => {
  render(<PartKindIcon part={{ kind: "sensor" }} />, root);
  expect(root.querySelector("svg")?.getAttribute("width")).toBe("16");
  expect(root.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 24 24");
  expect(root.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  expect(paths()).toEqual(PART_ICONS.sensor.paths);
  render(<PartCategoryIcon category="sensor" size={16} />, root);
  expect(paths()).toEqual(PART_ICONS.sensor.paths);
});
it("updates PNP and explicit choices immediately without changing the selected part type", () => {
  render(<PartKindIcon part={{ kind: "transistor", props: { polarity: "PNP" } }} />, root);
  expect(paths()).toEqual(PART_ICONS["transistor-pnp"].paths);
  render(<PartKindIcon part={{ kind: "transistor", props: { polarity: "PNP" }, iconId: "led" }} />, root);
  expect(paths()).toEqual(PART_ICONS.led.paths);
});
it("offers a controlled icon choice and restores Automatic without changing the electrical kind", () => {
  let selected: string | undefined;
  function Harness() {
    const [iconId, setIconId] = useState<string | undefined>(); selected = iconId;
    return <PartIconPicker part={{ kind: "module", iconId }} onChange={setIconId} />;
  }
  act(() => render(<Harness />, root));
  choose("Display"); expect(selected).toBe("display"); expect(paths()).toEqual(PART_ICONS.display.paths);
  choose("Automatic (component type)"); expect(selected).toBeUndefined(); expect(paths()).toEqual(PART_ICONS.module.paths);
});
it("keeps an unknown saved icon editable while displaying its type fallback", () => {
  act(() => render(<PartIconPicker part={{ kind: "sensor", iconId: "future-icon" }} onChange={() => {}} />, root));
  expect(root.textContent).toContain("Saved icon: future-icon"); expect(paths()).toEqual(PART_ICONS.sensor.paths);
});
it("uses the component icon for Quick Add library rows while retaining their My Library label", () => {
  act(() => render(<QuickAddPopover screenX={20} screenY={20} worldPos={{ x: 0, y: 0 }} hasCustomLayout={false}
    userLibrary={[{ id: "sensor", label: "My sensor", savedAt: "2026-12-08T00:00:00Z", spec: { kind: "module", iconId: "sensor" } },
      { id: "uno", label: "My Uno", savedAt: "2026-12-08T00:00:00Z", spec: { template: "arduino/uno-r3" } }]}
    onQuickAddPartAt={() => {}} onOpenAddPartAt={() => {}} onFitToCircuit={() => {}} onResetLayout={() => {}} onClose={() => {}} />, root));
  for (const [name, icon] of [["My sensor", PART_ICONS.sensor], ["My Uno", PART_ICONS.mcu]] as const) {
    const row = [...root.querySelectorAll<HTMLButtonElement>('.jb-quickadd-row')].find(button => button.textContent?.includes(name))!;
    expect(row.textContent).toContain("My Library");
    expect([...row.querySelectorAll('g[data-part-icon] path')].map(p => p.getAttribute('d'))).toEqual(icon.paths);
    expect(row.querySelector('g[data-part-icon]')?.closest('svg')?.getAttribute('width')).toBe("16");
  }
});
it("adds and saves a custom board with the chosen icon, leaving its kind and pins intact", () => {
  const added = vi.fn<(board: Omit<BoardSpec, "id">) => void>(), saved = vi.fn();
  act(() => render(<AddPartModal userLibrary={[]} onAddPart={added} onSaveSpecToLibrary={saved}
    onDeleteLibraryItem={() => {}} onImportLibraryJson={() => true} onClose={() => {}} />, root));
  click([...root.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === "Custom")!);
  choose("Sensor");
  click(root.querySelector<HTMLButtonElement>('button[data-local-submit][form="jb-custom-board-form"]')!);
  expect(added).toHaveBeenCalledOnce(); expect(saved).toHaveBeenCalledOnce();
  expect(added.mock.calls[0]![0]).toMatchObject({ kind: "module", iconId: "sensor", pins: { left: ["VCC", "GND", "SDA", "SCL"] } });
  expect(saved.mock.calls[0]![0]).toEqual(added.mock.calls[0]![0]);
});
