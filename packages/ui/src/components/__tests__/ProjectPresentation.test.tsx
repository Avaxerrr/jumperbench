// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { MarkdownPreview } from "../MarkdownPreview.js";
import { FilterTabs } from "../FilterTabs.js";
import type { ComputedDiagram } from "@jumperbench/core";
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
it("keeps focus options hidden until hover and collapses on leave or selection", () => {
  const select = vi.fn(), hover = vi.fn();
  const computed = { diagram: { tabs: ["All", "Power First", "LED"] }, wires: [] } as unknown as ComputedDiagram;
  render(<FilterTabs computed={computed} activeTab="All" hoveredTab={null} selectedWireId={null}
    canUndo={false} canRedo={false} onSelectTab={select} onHoverTab={hover}
    onClearSelection={() => {}} onOpenAddPart={() => {}} onUndo={() => {}} onRedo={() => {}}
    />, root);
  const pill = root.querySelector(".jb-float-filter-pill")!;
  expect(root.querySelector(".jb-float-filter-scroll")).toBeNull();
  act(() => { pill.dispatchEvent(new MouseEvent("mouseenter")); });
  expect(root.querySelectorAll(".jb-float-filter-scroll button")).toHaveLength(3);
  act(() => { pill.dispatchEvent(new MouseEvent("mouseleave")); });
  expect(root.querySelector(".jb-float-filter-scroll")).toBeNull();
  act(() => { pill.dispatchEvent(new MouseEvent("mouseenter")); });
  act(() => { root.querySelectorAll<HTMLButtonElement>(".jb-float-filter-scroll button")[2]!.click(); });
  expect(select).toHaveBeenCalledWith("LED");
  act(() => { pill.dispatchEvent(new MouseEvent("mouseleave")); });
  expect(hover).toHaveBeenLastCalledWith(null);
  expect(root.querySelector(".jb-float-filter-scroll")).toBeNull();
});
