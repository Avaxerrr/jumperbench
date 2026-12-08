// @vitest-environment happy-dom
import { render, type ComponentChild } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { computeDiagram, getBoardProfile, getComponentGuide, normalizeWiringSpec } from "@jumperbench/core";
import { BoardInfoModal } from "../BoardInfoModal.js";
import { FirmwareModal } from "../FirmwareModal.js";
import { PartInfoModal } from "../PartInfoModal.js";
import { ShortcutsModal } from "../ShortcutsModal.js";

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
