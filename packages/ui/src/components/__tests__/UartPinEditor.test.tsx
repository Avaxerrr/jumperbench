// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { expect, it } from "vitest";
import { normalizeWiringSpec, updatePinInSpec, type WiringSpecInput } from "@jumperbench/core";
import { PinEditorModal } from "../PinEditorModal.js";

it("assigns, preserves on rename, and clears the UART role in Edit Pin", () => {
  const root = document.createElement("div");
  document.body.append(root);
  let spec: WiringSpecInput = {
    title: "UART pin editor",
    boards: [{ id: "esp", catalogId: "mcu-esp32-s3" }], wires: [],
  };
  const open = () => {
    const diagram = normalizeWiringSpec(spec);
    const pin = diagram.pinMap.get("esp.GPIO17")!;
    act(() => render(<PinEditorModal board={diagram.boards[0]!} pin={pin}
      onSave={patch => { spec = updatePinInSpec(spec, "esp", pin.id, patch); }}
      onDelete={() => {}} onClose={() => render(null, root)} />, root));
  };
  const select = (name: string) => {
    act(() => root.querySelector<HTMLButtonElement>('[aria-label="Category or Role"]')!.click());
    const option = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="option"]')).find(o => o.textContent === name);
    act(() => option!.click());
  };
  const save = () => act(() => root.querySelector<HTMLButtonElement>("[data-local-submit]")!.click());
  try {
    open();
    select("UART RX");
    save();
    expect(spec.boards[0]!.uartRoles).toEqual({ GPIO17: "uart_rx" });
    expect(spec.boards[0]!.pins).toBeUndefined();
    open();
    const label = root.querySelector<HTMLInputElement>('input[type="text"]')!;
    act(() => {
      label.value = "GPIO17 (TX)";
      label.dispatchEvent(new Event("input", { bubbles: true }));
    });
    save();
    expect(normalizeWiringSpec(spec).pinMap.get("esp.GPIO17")).toMatchObject({ label: "GPIO17 (TX)", role: "uart_rx" });
    open();
    select("GPIO / Digital");
    save();
    expect(spec.boards[0]!.uartRoles).toBeUndefined();
    expect(normalizeWiringSpec(spec).pinMap.get("esp.GPIO17")!.role).toBe("gpio");
  } finally {
    render(null, root);
    root.remove();
  }
});
