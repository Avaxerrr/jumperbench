// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { MarkdownPreview } from "../MarkdownPreview.js";
import { FilterTabs } from "../FilterTabs.js";
import type { ComputedDiagram } from "@jumperbench/core";
import { ProjectMenu } from "../ProjectMenu.js";
const root = document.createElement("div");
document.body.append(root);
afterEach(() => render(null, root));
it("renders Markdown formatting while escaping HTML and blocking embedded requests", () => {
  render(<MarkdownPreview text={'# Guide\n\n**Read this**\n\n| Pin | Role |\n| --- | --- |\n| 1 | GND |\n\n```cpp\nvoid setup() {}\n```\n\n<script>alert(1)</script>\n\n![tracking](https://example.com/pixel)\n\n[unsafe](javascript:alert(1))\n\n[Docs](https://example.com)'} />, root);
  expect(root.querySelector("h1")?.textContent).toBe("Guide");
  expect(root.querySelector("strong")?.textContent).toBe("Read this");
  expect(root.querySelector("table td")?.textContent).toBe("1");
  expect(root.querySelector("pre code")?.textContent).toContain("void setup");
  expect(root.querySelector("script, img, iframe")).toBeNull();
  expect(root.querySelector('a[href^="javascript:"]')).toBeNull();
  expect(root.querySelector("a")?.getAttribute("rel")).toBe("noopener noreferrer");
});
it("opens project actions on hover and supports click and Escape", () => {
  const open = vi.fn();
  render(<ProjectMenu onOpenCode={open} codeOpen={false} onOpenSavedCircuits={() => {}} savedCircuitCount={3} />, root);
  const wrapper = root.firstElementChild!;
  const trigger = root.querySelector("button")!;
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(root.querySelector(".jb-project-menu-items")).toBeNull();
  act(() => { wrapper.dispatchEvent(new MouseEvent("mouseenter")); });
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  act(() => trigger.click());
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(root.textContent).toContain("Saved on this computer · 3");
  act(() => root.querySelector<HTMLButtonElement>(".jb-project-menu-items button")!.click());
  expect(open).toHaveBeenCalledOnce();
  act(() => { wrapper.dispatchEvent(new MouseEvent("mouseenter")); });
  trigger.focus();
  act(() => { wrapper.dispatchEvent(new MouseEvent("mouseleave")); });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  act(() => trigger.click());
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  act(() => { trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
});

it("keeps focus options hidden until hover and collapses on leave or selection", () => {
  const select = vi.fn(), hover = vi.fn();
  const computed = { diagram: { tabs: ["All", "Power First", "LED"] }, wires: [] } as unknown as ComputedDiagram;
  render(<FilterTabs computed={computed} activeTab="All" hoveredTab={null} selectedWireId={null}
    canUndo={false} canRedo={false} onSelectTab={select} onHoverTab={hover}
    onClearSelection={() => {}} onOpenAddPart={() => {}} onUndo={() => {}} onRedo={() => {}}
    onOpenCode={() => {}} codeOpen={false} />, root);
  const pill = root.querySelector(".jb-float-filter-pill")!;
  expect(root.querySelector(".jb-focus-dropdown")).toBeNull();
  act(() => { pill.dispatchEvent(new MouseEvent("mouseenter")); });
  expect(root.querySelectorAll(".jb-focus-dropdown button")).toHaveLength(3);
  act(() => { pill.dispatchEvent(new MouseEvent("mouseleave")); });
  expect(root.querySelector(".jb-focus-dropdown")).toBeNull();
  act(() => { pill.dispatchEvent(new MouseEvent("mouseenter")); });
  act(() => { root.querySelectorAll<HTMLButtonElement>(".jb-focus-dropdown button")[2]!.click(); });
  expect(select).toHaveBeenCalledWith("LED");
  expect(hover).toHaveBeenLastCalledWith(null);
  expect(root.querySelector(".jb-focus-dropdown")).toBeNull();
});
