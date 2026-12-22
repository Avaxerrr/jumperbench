// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { InspectorPreset } from "../CatalogChoices.js";
import { AddPartModal } from "../AddPartModal.js";
import { QuickAddPopover } from "../canvas/QuickAddPopover.js";
import { rememberPart, saveQuickPreferences } from "../../state/quickParts.js";
import type { SavedLibraryItem } from "@jumperbench/core";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => {
  act(() => render(null, root));
  saveQuickPreferences({ recent: [], favorites: [] });
});
function catalog(query: string, items: SavedLibraryItem[] = []) {
  const add = vi.fn();
  act(() => render(<AddPartModal userLibrary={items} onAddPart={add} onClose={() => {}}
    onSaveSpecToLibrary={() => {}} onImportLibraryJson={() => true} onDeleteLibraryItem={() => {}} />, root));
  input(".jb-search-input", query);
  return add;
}
function quick() {
  const add = vi.fn();
  act(() => render(<QuickAddPopover screenX={0} screenY={0} worldPos={{x:0,y:0}}
    hasCustomLayout={false} userLibrary={[]} onClose={() => {}} onOpenAddPartAt={() => {}}
    onFitToCircuit={() => {}} onResetLayout={() => {}} onQuickAddPartAt={add} />, root));
  return add;
}
function input(selector: string, value: string) {
  const el = root.querySelector<HTMLInputElement>(selector)!;
  act(() => { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); });
}
const click = (selector: string) => act(() => root.querySelector<HTMLButtonElement>(selector)!.click());
const submit = ".jb-modal-footer button";
const cards = ".jb-template-card";

it("selects a resistance, rejects an empty value and remembers the custom rating without the user's label", () => {
  const add = catalog("resistor");
  expect(root.querySelectorAll('[data-catalog-id="family:resistor"]')).toHaveLength(1);
  expect(root.querySelectorAll("[data-template]")).toHaveLength(6);
  input(".jb-field-row input", "Private resistor label");
  click('[data-template="resistor-10k"]');
  const resistance = '[aria-label^="Resistance"]';
  input(resistance, "");
  expect(root.querySelector<HTMLButtonElement>(submit)!.disabled).toBe(true);
  input(resistance, "1234");
  click(submit);
  const spec = add.mock.lastCall![0];
  expect(spec).toMatchObject({ catalogId: "resistor-10k", props: { resistanceOhms: 1234 }, name: "Private resistor label" });
  rememberPart(spec, []);
  expect(localStorage.getItem("jumperbench.quickParts.v1")).not.toContain(spec.name);
  const readd = quick();
  click('[role="option"]');
  expect(readd.mock.lastCall![0].props).toEqual(spec.props);
});

it.each([2.45, 3.2])("recalls a configured LED at %s V after pinning and clearing recent items", voltage => {
  const add = catalog("blue led");
  expect(root.querySelector('[aria-label="Blue"]')?.getAttribute("aria-pressed")).toBe("true");
  click('[aria-label="Orange"]');
  click('[aria-label="Diameter (mm)"]');
  const diameter = [...root.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "10")!;
  act(() => diameter.click());
  input('[aria-label="Custom LED color"]', "#abcd12");
  input('[aria-label^="Forward Voltage"]', String(voltage));
  click(submit);
  const spec = add.mock.lastCall![0];
  expect(spec.props).toMatchObject({ color: "#ABCD12", diameterMm: "10", forwardVoltageV: voltage });
  rememberPart(spec, []);
  const readd = quick();
  click(".jb-pin-part");
  click(".jb-clear-recent");
  click('[role="option"]');
  expect(readd.mock.lastCall![0]).toEqual(spec);
});

it("loads one motor family and switches the actual model and power reference", () => {
  const add = catalog("EMAX ECO II");
  expect(root.querySelectorAll(cards)).toHaveLength(1);
  click('[data-template="emax/eco-ii-2207-1900kv"]');
  expect(root.textContent).toContain("45 A");
  click(submit);
  expect(add.mock.lastCall![0]).toMatchObject({ catalogId: "emax/eco-ii-2207-1900kv", props: { kv: 1900, peakA: 45 } });
});

it("retains LiPo capacity when selecting the cell count and reusing that combination", () => {
  const add = catalog("LiPo battery");
  input('[aria-label^="Capacity"]', "1600");
  click('[data-template="battery-lipo-4s"]');
  click(submit);
  const spec = add.mock.lastCall![0];
  expect(spec).toMatchObject({ catalogId: "battery-lipo-4s", voltage: "14.8V", props: { capacityMah: 1600 } });
  rememberPart(spec, []);
  const readd = quick();
  click('[role="option"]');
  expect(readd.mock.lastCall![0]).toEqual(spec);
});

it("places the matching saved part instead of the previous stock result", () => {
  const item = { id: "saved", label: "C3 breakout", description: "Auxiliary", savedAt: "2026-01-01", spec: { kind: "module" } };
  const add = catalog("C3 auxiliary", [item]);
  expect(root.querySelectorAll(cards)).toHaveLength(1);
  click(cards);
  click(submit);
  expect(add.mock.lastCall![0]).toBe(item.spec);
});

it("shows one quick search row per family and places the matching preset", () => {
  const add = quick();
  input(".jb-quickadd-input", "10k resistor");
  click('[role="option"]');
  expect(add.mock.lastCall![0].catalogId).toBe("resistor-10k");
});

it("previews the stock replacement in the inspector before applying it", () => {
  const apply = vi.fn();
  act(() => render(<InspectorPreset catalogId="barrel-jack-5521" onApply={apply} />, root));
  const choose = () => {
    click('[aria-label="Catalog preset"]');
    act(() => root.querySelectorAll<HTMLButtonElement>('[role="option"]')[1]!.click());
  };
  choose();
  expect(root.textContent).toContain("Changes that disconnect wires are blocked");
  expect(apply).not.toHaveBeenCalled();
  click(".jb-btn-ghost");
  expect(apply).not.toHaveBeenCalled();
  expect(root.textContent).not.toContain("Apply preset");
  choose();
  click(".jb-btn-primary");
  expect(apply).toHaveBeenCalledExactlyOnceWith("barrel-jack-5521-switched");
  expect(root.textContent).not.toContain("Apply preset");
  expect(root.querySelector('[aria-label="Catalog preset"]')?.textContent).toContain("standard");
});
