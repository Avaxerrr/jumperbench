// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { ThemedNumberInput } from "../FormControls.js";

const root = document.createElement("div");
document.body.append(root);
afterEach(() => render(null, root));

it("accepts valid values independently of the adjustment increment", () => {
  render(<ThemedNumberInput value="10000" min={1} max={10000000} step={10} ariaLabel="Resistance" onChange={() => {}} />, root);
  const input = root.querySelector("input")!;
  expect(input.step).toBe("any");
  expect(input.validity.stepMismatch).toBe(false);
  expect(input.validity.valid).toBe(true);
});

it("preserves keyboard and button increments without snapping to a minimum-based grid", () => {
  const change = vi.fn();
  render(<ThemedNumberInput value="10000" min={1} max={10000000} step={10} ariaLabel="Resistance" onChange={change} />, root);
  const input = root.querySelector("input")!;
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
  });
  expect(change).toHaveBeenLastCalledWith("10010");
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  expect(change).toHaveBeenLastCalledWith("9990");
  act(() => root.querySelector<HTMLButtonElement>('button[aria-label="Increase Resistance"]')!.click());
  expect(change).toHaveBeenLastCalledWith("10010");
});
