// @vitest-environment happy-dom
import { render, type ComponentChild } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, getBoardProfile, getComponentGuide, normalizeWiringSpec } from "@jumperbench/core";
import type { JumperBenchBridge } from "../../bridge/types.js";
import { AddPartModal } from "../AddPartModal.js";
import { BoardInfoModal } from "../BoardInfoModal.js";
import { CanvasGroupModal } from "../CanvasGroupModal.js";
import { DeviceFirmwareModal } from "../DeviceFirmwareModal.js";
import { FirmwareModal } from "../FirmwareModal.js";
import { PartInfoModal } from "../PartInfoModal.js";
import { PinEditorModal } from "../PinEditorModal.js";
import { SavedCircuitsPanel } from "../SavedCircuitsPanel.js";
import { ShortcutsModal } from "../ShortcutsModal.js";
import { useDialogKeyboard } from "../useDialogKeyboard.js";

const root = document.createElement("div"); document.body.append(root);
const computed = computeDiagram(normalizeWiringSpec({ title: "Modal keyboard timing", boards: [
  { id: "uno", template: "arduino/uno-r3" }, { id: "r", kind: "resistor", value: "1kΩ" },
], wires: [] }));
const uno = computed.diagram.boardMap.get("uno")!, resistor = computed.diagram.boardMap.get("r")!;
const fixtures: [string, (onClose: () => void) => ComponentChild][] = [
  ["Help", onClose => <ShortcutsModal onClose={onClose} />],
  ["Board details", onClose => <BoardInfoModal board={uno} profile={getBoardProfile(uno)!} onEditBoard={() => {}} onClose={onClose} />],
  ["Part details", onClose => <PartInfoModal board={resistor} guide={getComponentGuide(resistor)!} onEditBoard={() => {}} onClose={onClose} />],
  ["Firmware pin map", onClose => <FirmwareModal computed={computed} onClose={onClose} />],
  ["Full catalog", onClose => <AddPartModal userLibrary={[]} onAddPart={() => {}} onSaveSpecToLibrary={() => {}}
    onDeleteLibraryItem={() => {}} onImportLibraryJson={() => true} onClose={onClose} />],
  ["Group editor", onClose => <CanvasGroupModal initial={{ id: "g", name: "Group", boardIds: ["r"] }} boards={[resistor]}
    groups={[]} onSave={() => {}} onRemove={() => {}} onClose={onClose} />],
  ["Pin editor", onClose => <PinEditorModal board={uno} pin={uno.pins[0]!} onSave={() => {}} onDelete={() => {}} onClose={onClose} />],
  ["Device firmware", onClose => <DeviceFirmwareModal bridge={{} as JumperBenchBridge} diagramId="one" onClose={onClose} />],
  ["Saved circuits", onClose => <SavedCircuitsPanel bridge={{} as JumperBenchBridge} openDiagramIds={[]} busyDiagramIds={[]}
    onCount={() => {}} onDeleted={() => {}} onClose={onClose} />],
];
const escape = () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
afterEach(() => { render(null, root); });

it.each(fixtures)("%s closes on Escape immediately after becoming visible", (_name, modal) => {
  const close = vi.fn();
  // Deliberately send input before passive effects: users can type before the next paint.
  render(modal(close), root);
  expect(root.querySelector('[role="dialog"]')).not.toBeNull();
  escape();
  expect(close).toHaveBeenCalledOnce();
});

it.each(fixtures)("%s uses the current close action immediately after updating", (_name, modal) => {
  const previous = vi.fn(), current = vi.fn();
  render(modal(previous), root); render(modal(current), root);
  escape();
  expect(current).toHaveBeenCalledOnce();
  expect(previous).not.toHaveBeenCalled();
});

it.each(fixtures)("%s releases Escape when closed", (_name, modal) => {
  const close = vi.fn();
  render(modal(close), root); render(null, root);
  escape();
  expect(close).not.toHaveBeenCalled();
});

it("focuses catalog search and group name immediately when opened from the canvas", () => {
  const catalog = fixtures.find(([name]) => name === "Full catalog")![1];
  render(catalog(() => {}), root);
  expect(document.activeElement).toBe(root.querySelector('[aria-label="Search components"]'));
  render(null, root);
  const group = fixtures.find(([name]) => name === "Group editor")![1];
  render(group(() => {}), root);
  expect(document.activeElement).toBe(root.querySelector('[aria-label="Group name"]'));
});

function DialogFixture({ name, onClose }: { name: string; onClose: () => void }) {
  const dialog = useDialogKeyboard(onClose);
  return <div ref={dialog} role="dialog" aria-modal="true" aria-label={name} tabIndex={-1}>
    <button type="button">First {name}</button><button type="button">Last {name}</button>
  </div>;
}

it("lets only the topmost dialog consume Escape and ignores held or composing Escape", () => {
  const outer = vi.fn(), inner = vi.fn();
  render(<><DialogFixture name="Outer" onClose={outer} /><DialogFixture name="Inner" onClose={inner} /></>, root);
  for (const options of [{ repeat: true }, { isComposing: true }]) {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...options }));
  }
  expect(inner).not.toHaveBeenCalled();
  escape(); expect(inner).toHaveBeenCalledOnce(); expect(outer).not.toHaveBeenCalled();
});

it("wraps Tab within the dialog and restores the previously focused canvas when closed", () => {
  const canvas = document.createElement("div"); canvas.tabIndex = 0; document.body.append(canvas); canvas.focus();
  render(<DialogFixture name="Focus" onClose={() => {}} />, root);
  const controls = [...root.querySelectorAll<HTMLButtonElement>("button")];
  expect(document.activeElement).toBe(controls[0]);
  act(() => { controls[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })); });
  expect(document.activeElement).toBe(controls[1]);
  act(() => { controls[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })); });
  expect(document.activeElement).toBe(controls[0]);
  render(null, root); expect(document.activeElement).toBe(canvas); canvas.remove();
});

it("lets a nested dropdown consume Escape without closing its parent dialog", () => {
  const close = vi.fn(); render(<DialogFixture name="Dropdown owner" onClose={close} />, root);
  const input = document.createElement("input"); root.querySelector('[role="dialog"]')!.append(input);
  input.addEventListener("keydown", event => { event.preventDefault(); event.stopPropagation(); });
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  expect(close).not.toHaveBeenCalled();
});
