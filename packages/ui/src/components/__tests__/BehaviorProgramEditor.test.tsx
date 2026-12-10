// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { normalizeWiringSpec } from "@jumperbench/core";
import { BehaviorProgramEditor } from "../BehaviorProgramEditor.js";

const root = document.createElement("div"); document.body.append(root);
afterEach(() => act(() => render(null, root)));
const board = normalizeWiringSpec({ title: "Program editor", boards: [{ id: "control", template: "raspberrypi/pico-2" }], wires: [] }).boards[0]!;
const change = (value: string) => act(() => { const input = root.querySelector("textarea")!; input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); });
const apply = () => [...root.querySelectorAll("button")].find(b => b.textContent === "Apply behavior program")!;

it("rejects malformed programs and missing pins, saves valid data and removes explicitly", () => {
  const save = vi.fn(); act(() => render(<BehaviorProgramEditor board={board} onApply={save} />, root));
  change("{invalid"); expect(apply().disabled).toBe(true);
  change(JSON.stringify({ version: 1, instructions: [{ op: "write", pinId: "absent", value: "high" }] }));
  expect(apply().disabled).toBe(true); expect(root.textContent).toContain("missing/unused contact");
  const program = { version: 1, instructions: [{ op: "wait", seconds: 1 }, { op: "jump", target: 0 }] };
  change(JSON.stringify(program)); expect(apply().disabled).toBe(false); act(() => apply().click());
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining(program));
  change(""); act(() => apply().click()); expect(save).toHaveBeenLastCalledWith(null);
});

it("loads another selected board's program without carrying an invalid draft", () => {
  act(() => render(<BehaviorProgramEditor board={board} onApply={() => {}} />, root)); change("broken");
  const other = { ...board, id: "other", behaviorProgram: { version: 1 as const, enabled: true, resetOnPowerLoss: true, registers: {}, instructions: [{ op: "halt" as const }] } };
  act(() => render(<BehaviorProgramEditor board={other} onApply={() => {}} />, root));
  expect(root.querySelector("textarea")!.value).toContain('"halt"'); expect(apply().disabled).toBe(false);
});
