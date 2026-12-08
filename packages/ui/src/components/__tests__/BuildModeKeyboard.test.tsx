// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { computeDiagram, normalizeWiringSpec } from "@jumperbench/core";
import { BuildModeBar } from "../BuildModeBar.js";

const host = document.createElement("div");
const targetHost = document.createElement("div");
document.body.append(host, targetHost);
const computed = computeDiagram(normalizeWiringSpec({ title: "Build keyboard regression", boards: [
  { id: "battery", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor", value: "1kΩ" },
], wires: [{ from: "battery.POS", to: "r.A" }, { from: "r.B", to: "battery.NEG" }] }));
const handlers = { onPrev: vi.fn(), onNext: vi.fn(), onMarkWiredAndNext: vi.fn(), onExit: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  act(() => render(<BuildModeBar computed={computed} orderedWires={computed.wires} stepIndex={0}
    wiredKeys={new Set()} colorOverrides={{}} theme="dark" {...handlers} />, host));
});
afterEach(() => { act(() => render(null, host)); targetHost.replaceChildren(); });

function key(target: EventTarget, value: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: value, code: value === " " ? "Space" : value,
    bubbles: true, cancelable: true, ...init });
  act(() => { target.dispatchEvent(event); });
  return event;
}
function expectNoActions() { for (const callback of Object.values(handlers)) expect(callback).not.toHaveBeenCalled(); }

it("uses the current step's shortcut immediately after a render, before passive effects run", () => {
  const nextMark = vi.fn();
  render(<BuildModeBar computed={computed} orderedWires={computed.wires} stepIndex={1}
    wiredKeys={new Set()} colorOverrides={{}} theme="dark" {...handlers}
    onMarkWiredAndNext={nextMark} />, host);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }));
  expect(nextMark).toHaveBeenCalledOnce();
  expect(handlers.onMarkWiredAndNext).not.toHaveBeenCalled();
});

it.each([" ", "ArrowRight", "ArrowLeft", "Escape"])("does not handle %s behind an open dialog when focus remains on the canvas", value => {
  targetHost.innerHTML = '<div role="dialog" aria-label="Help"><button>Close</button></div>';
  key(document.body, value);
  expectNoActions();
});

it("keeps normal Build shortcuts available from noninteractive canvas targets", () => {
  const canvas = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const wire = document.createElementNS("http://www.w3.org/2000/svg", "path");
  canvas.append(wire); targetHost.append(canvas);
  expect(key(wire, " ").defaultPrevented).toBe(true);
  expect(key(wire, "ArrowRight").defaultPrevented).toBe(true);
  expect(key(wire, "ArrowLeft").defaultPrevented).toBe(true);
  key(wire, "Escape");
  for (const callback of Object.values(handlers)) expect(callback).toHaveBeenCalledOnce();
});

it.each([" ", "ArrowRight", "ArrowLeft", "Escape"])("ignores repeated %s events instead of advancing or completing extra wires", value => {
  key(document.body, value, { repeat: true });
  expectNoActions();
});

it.each([
  '<input type="checkbox">', '<textarea></textarea>', '<select><option>A</option></select>',
  '<button><span data-target>Exit</span></button>', '<a href="#"><span data-target>Help</span></a>',
  '<details><summary><span data-target>Settings</span></summary></details>',
  '<div contenteditable="true"><span data-target>Editable title</span></div>',
  '<div contenteditable="plaintext-only"><span data-target>Editable text</span></div>',
  '<div role="button"><svg><path data-target /></svg></div>',
  '<div role="tab" tabindex="0">Parts</div>',
])("keeps keyboard events inside focused interactive controls: %s", html => {
  targetHost.innerHTML = html;
  const target = targetHost.querySelector("[data-target]") ?? targetHost.firstElementChild!;
  for (const value of [" ", "ArrowRight", "ArrowLeft"])
    expect(key(target, value).defaultPrevented).toBe(false);
  expectNoActions();
});

it.each([
  '<button><span data-target>Next</span></button>', '<a href="#"><span data-target>Help</span></a>',
  '<div role="button"><svg><path data-target /></svg></div>', '<span role="link" tabindex="0">Help</span>',
])("preserves Escape-to-exit from ordinary buttons and links: %s", html => {
  targetHost.innerHTML = html;
  const target = targetHost.querySelector("[data-target]") ?? targetHost.firstElementChild!;
  key(target, "Escape");
  expect(handlers.onExit).toHaveBeenCalledOnce();
  expect(handlers.onMarkWiredAndNext).not.toHaveBeenCalled();
  expect(handlers.onNext).not.toHaveBeenCalled();
  expect(handlers.onPrev).not.toHaveBeenCalled();
});

it.each([
  '<input>', '<textarea></textarea>', '<select><option>A</option></select>',
  '<details><summary data-target>Settings</summary></details>',
  '<div contenteditable="true"><span data-target>Editable title</span></div>',
  '<div role="tab" tabindex="0">Parts</div>',
  '<div role="dialog"><button data-target>Close editor</button></div>',
  '<div role="menu"><button data-target>Export</button></div>',
])("keeps Escape owned by editors and native/custom widgets: %s", html => {
  targetHost.innerHTML = html;
  const target = targetHost.querySelector("[data-target]") ?? targetHost.firstElementChild!;
  expect(key(target, "Escape").defaultPrevented).toBe(false);
  expectNoActions();
});

it("respects an Escape event handled by a child control", () => {
  const control = document.createElement("button");
  control.addEventListener("keydown", event => event.preventDefault());
  targetHost.append(control);
  expect(key(control, "Escape").defaultPrevented).toBe(true);
  expectNoActions();
});

it("does not replace Exit button Space activation with marking a wire", () => {
  const exit = host.querySelector<HTMLButtonElement>(".jb-btn-ghost")!;
  exit.focus();
  expect(key(exit, " ").defaultPrevented).toBe(false);
  expectNoActions();
  // Browser Space activation remains available because keydown was not canceled.
  act(() => { exit.click(); });
  expect(handlers.onExit).toHaveBeenCalledOnce();
  expect(handlers.onMarkWiredAndNext).not.toHaveBeenCalled();
});

it("respects events already handled by another view and composing/modifier shortcuts", () => {
  const handled = new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true });
  handled.preventDefault();
  act(() => { document.body.dispatchEvent(handled); });
  for (const init of [{ isComposing: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }])
    key(document.body, " ", init);
  expectNoActions();
});
