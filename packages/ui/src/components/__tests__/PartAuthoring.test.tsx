// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { registerPartPackage } from "@jumperbench/core";
import { workflowExample } from "../../../../core/src/parts/examples/workflow.example.js";
import { moduleExample } from "../../../../core/src/parts/examples/module.example.js";
import { AddPartModal } from "../AddPartModal.js";
import { QuickAddPopover } from "../canvas/QuickAddPopover.js";
import { ComponentPropertyFields } from "../ComponentPropertyFields.js";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => render(null, root));
beforeAll(() => { registerPartPackage(moduleExample); registerPartPackage(workflowExample); });

it("selects on click and double-clicks the correct preset once, keeping a custom name", () => {
  const add = vi.fn(), close = vi.fn();
  act(() => render(<AddPartModal userLibrary={[]} onAddPart={add} onSaveSpecToLibrary={() => {}}
    onDeleteLibraryItem={() => {}} onImportLibraryJson={() => true} onClose={close} />, root));
  const search = root.querySelector<HTMLInputElement>(".jb-search-input")!;
  act(() => { search.value = "barrel-jack-5521"; search.dispatchEvent(new Event("input", { bubbles: true })); });
  const cards = root.querySelectorAll<HTMLButtonElement>(".jb-template-card");
  expect(cards).toHaveLength(1);
  const card = cards[0]!;
  act(() => root.querySelector<HTMLButtonElement>('[data-template="barrel-jack-5521-switched"]')!.click());
  act(() => card.click());
  expect(add).not.toHaveBeenCalled();
  const name = root.querySelector<HTMLInputElement>(".jb-field-row input")!;
  act(() => { name.value = "C3 input"; name.dispatchEvent(new Event("input", { bubbles: true })); });
  act(() => card.click());
  act(() => { card.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
  expect(add).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ catalogId: "barrel-jack-5521-switched", name: "C3 input" }));
  expect(close).toHaveBeenCalledTimes(1);
});

it("double-clicks My Library rows without treating nested buttons as row actions", () => {
  const add = vi.fn(), remove = vi.fn();
  const item = { id: "mine", label: "Mine", savedAt: "2026-01-01", spec: { name: "Mine", kind: "module" } };
  act(() => render(<AddPartModal userLibrary={[item]} onAddPart={add} onSaveSpecToLibrary={() => {}}
    onDeleteLibraryItem={remove} onImportLibraryJson={() => true} onClose={() => {}} />, root));
  const row = root.querySelector<HTMLElement>(".jb-library-row")!;
  const del = row.querySelector<HTMLButtonElement>("[aria-label='Delete Mine']")!;
  act(() => { del.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
  expect(add).not.toHaveBeenCalled();
  act(() => { row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
  expect(add).toHaveBeenCalledExactlyOnceWith(item.spec);
  expect(remove).not.toHaveBeenCalled();
});

it("discovers a new module in Add Part and Quick Add from a single database registration", () => {
  const add = vi.fn();
  act(() => render(<AddPartModal userLibrary={[]} onAddPart={add} onSaveSpecToLibrary={() => {}}
    onDeleteLibraryItem={() => {}} onImportLibraryJson={() => true} onClose={() => {}} />, root));
  const search = root.querySelector<HTMLInputElement>(".jb-search-input")!;
  act(() => { search.value = "example i2c"; search.dispatchEvent(new Event("input", { bubbles: true })); });
  const card = root.querySelector<HTMLButtonElement>(".jb-template-card")!;
  expect(card.textContent).toContain("Example I2C sensor");
  act(() => card.click());
  const addButton = Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(button => button.textContent?.includes("Add Example I2C sensor"))!;
  act(() => addButton.click());
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ template: "example/i2c-sensor" }));
  act(() => render(<QuickAddPopover screenX={0} screenY={0} worldPos={{x:0,y:0}} userLibrary={[]}
    hasCustomLayout={false} onQuickAddPartAt={() => {}} onOpenAddPartAt={() => {}} onFitToCircuit={() => {}}
    onResetLayout={() => {}} onClose={() => {}} />, root));
  const quickSearch = root.querySelector<HTMLInputElement>("input")!;
  act(() => { quickSearch.value = "example i2c"; quickSearch.dispatchEvent(new Event("input", { bubbles: true })); });
  expect(root.textContent).toContain("Example I2C sensor");
});

it("renders arbitrary registered properties and sends typed changes through reusable controls", () => {
  const change = vi.fn();
  render(<ComponentPropertyFields values={{ label: "Initial", resistance: 1000 }} onChange={change} properties={[
    { key:"label", label:"Label", type:"text", defaultValue:"Initial" },
    { key:"resistance", label:"Resistance", type:"number", defaultValue:1000, presets:[{label:"2kΩ",value:2000}] },
  ]} />, root);
  const text = root.querySelector<HTMLInputElement>('input[aria-label="Label"]')!;
  act(() => { text.value = "Updated"; text.dispatchEvent(new Event("input", {bubbles:true})); });
  expect(change).toHaveBeenCalledWith("label", "Updated");
  act(() => root.querySelector<HTMLButtonElement>('button[aria-label="Resistance: 2kΩ"]')!.click());
  expect(change).toHaveBeenCalledWith("resistance", 2000);
});

it("discovers and adds a new family from its package with no UI-specific definition", () => {
  const add = vi.fn();
  act(() => render(<AddPartModal userLibrary={[]} onAddPart={add} onSaveSpecToLibrary={() => {}}
    onDeleteLibraryItem={() => {}} onImportLibraryJson={() => true} onClose={() => {}} />, root));
  const search = root.querySelector<HTMLInputElement>(".jb-search-input")!;
  act(() => { search.value = "example workflow peripheral"; search.dispatchEvent(new Event("input", { bubbles: true })); });
  act(() => root.querySelector<HTMLButtonElement>(".jb-template-card")!.click());
  const button = Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(item => item.textContent?.includes("Add Example workflow peripheral"))!;
  act(() => button.click());
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ kind: "example-workflow-peripheral" }));
});
