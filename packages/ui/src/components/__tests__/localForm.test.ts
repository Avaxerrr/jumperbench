// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { handleLocalFormKeyDown, submitLocalForm } from "../localForm.js";

const root = document.createElement("div"); document.body.append(root);
let form: HTMLFormElement, button: HTMLButtonElement, input: HTMLInputElement;
let saved = vi.fn<() => void>();
beforeEach(() => {
  root.innerHTML = '<form id="local-test"><input required value="Valid"><textarea></textarea></form><button type="button" form="local-test" data-local-submit>Save</button>';
  form = root.querySelector("form")!; button = root.querySelector("button")!; input = root.querySelector("input")!; saved = vi.fn<() => void>();
  form.addEventListener("submit", event => { event.preventDefault(); saved(); });
  form.addEventListener("keydown", handleLocalFormKeyDown);
  button.addEventListener("click", () => submitLocalForm(button.form));
  vi.spyOn(form, "requestSubmit").mockImplementation(() => { throw Error("Native forms blocked by host"); });
  vi.spyOn(form, "submit").mockImplementation(() => { throw Error("Native forms blocked by host"); });
});
afterEach(() => { root.replaceChildren(); vi.restoreAllMocks(); });
it("runs the local action from an external footer button without relying on native form submission", () => {
  button.click(); expect(saved).toHaveBeenCalledOnce(); expect(form.requestSubmit).not.toHaveBeenCalled(); expect(form.submit).not.toHaveBeenCalled();
});
it("supports Enter once, preserves text editing, and ignores repeat/composition events", () => {
  const enter = (target: HTMLElement, init: KeyboardEventInit = {}) => target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init }));
  expect(enter(input)).toBe(false); expect(saved).toHaveBeenCalledOnce();
  enter(input, { repeat: true }); enter(input, { isComposing: true }); enter(root.querySelector("textarea")!);
  expect(saved).toHaveBeenCalledOnce();
});
it("keeps required-field validation and respects a disabled Save action", () => {
  input.value = ""; button.click(); expect(saved).not.toHaveBeenCalled();
  input.value = "Valid"; button.disabled = true;
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  expect(saved).not.toHaveBeenCalled();
});
