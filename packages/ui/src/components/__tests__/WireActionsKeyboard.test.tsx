// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { normalizeWiringSpec } from "@jumperbench/core";
import { ColorPopover } from "../ColorPopover.js";
import { QuickAddPopover } from "../canvas/QuickAddPopover.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const wire = normalizeWiringSpec({ title: "Wire dialog controls", boards: [{ id: "a", pins: { left: ["P"] } }, { id: "b", pins: { left: ["P"] } }],
  wires: [{ from: "a.P", to: "b.P" }] }).wires[0]!;
const noop = () => {};
it("keeps Build wire actions non-destructive and lets Escape close the active dialog", () => {
  const close = vi.fn();
  act(() => render(<ColorPopover wire={wire} wireIndex={0} isWired={false} currentOverride={undefined}
    theme="dark" onToggleWired={noop} onSelectColor={noop} onUpdateNote={noop} onBreakWire={noop}
    onClose={close} allowDisconnect={false} />, root));
  expect(root.textContent).not.toContain("Disconnect");
  expect(root.querySelector('[role="dialog"]')?.contains(document.activeElement)).toBe(true);
  act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(close).toHaveBeenCalledOnce();
});
it("retains the explicit disconnect action in Workbench", () => {
  const disconnect = vi.fn();
  act(() => render(<ColorPopover wire={wire} wireIndex={0} isWired={false} currentOverride={undefined}
    theme="dark" onToggleWired={noop} onSelectColor={noop} onUpdateNote={noop} onBreakWire={disconnect} onClose={noop} />, root));
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.includes("Disconnect"))!;
  act(() => button.click()); expect(disconnect).toHaveBeenCalledOnce();
});
it("does not add components during composition or repeated Enter, and closes from footer focus", () => {
  const add = vi.fn(), close = vi.fn();
  act(() => render(<QuickAddPopover screenX={20} screenY={20} worldPos={{ x: 30, y: 40 }} userLibrary={[]}
    hasCustomLayout={false} onQuickAddPartAt={add} onOpenAddPartAt={noop} onFitToCircuit={noop}
    onResetLayout={noop} onClose={close} />, root));
  const input = root.querySelector("input")!;
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
  });
  expect(add).not.toHaveBeenCalled();
  const footer = root.querySelector<HTMLButtonElement>(".jb-quickadd-footer button")!;
  act(() => { footer.focus(); footer.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(close).toHaveBeenCalledOnce();
});
