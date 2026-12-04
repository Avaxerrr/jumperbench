// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JumperBenchBridge } from "../../bridge/types.js";
const editor = vi.hoisted(() => ({ change: (_text: string) => {}, text: "", destroy: vi.fn() }));
vi.mock("../sourceEditor.js", () => ({ mountSourceEditor: (_parent: HTMLElement, _file: string, text: string, change: (text: string) => void) => {
  editor.text = text; editor.change = change; return { destroy: editor.destroy };
} }));
import { ProjectFilesPanel } from "../ProjectFilesPanel.js";

let container: HTMLDivElement;
let disk: string, version: string;
let request: ReturnType<typeof vi.fn>;
const settle = async () => { for (let i = 0; i < 3; i++) await act(async () => {
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(15);
  else await new Promise((resolve) => setTimeout(resolve, 15));
}); };
function button(text: string) {
  const found = [...container.querySelectorAll("button")].find((item) => item.textContent === text);
  if (!found) throw new Error(`Missing button: ${text}`);
  return found;
}
beforeEach(() => {
  localStorage.clear(); disk = "void setup() {}"; version = "v1";
  container = document.createElement("div"); document.body.append(container);
  request = vi.fn(async (req) => {
    if (req.action === "tree") return { linked: true, root: "C:/project", entries: [{ name: "README.md", path: "README.md", directory: false }, { name: "main.ino", path: "main.ino", directory: false }, { name: "other.py", path: "other.py", directory: false }] };
    if (req.action === "read") return { linked: true, content: disk, version, path: req.path };
    if (req.expectedVersion !== version) throw new Error("File changed on disk");
    disk = req.content; version = "v2"; return { linked: true, content: disk, version, path: req.path };
  });
});
afterEach(() => { render(null, container); container.remove(); vi.useRealTimers(); });
async function mount() {
  render(<ProjectFilesPanel bridge={{ workspaceFiles: request } as unknown as JumperBenchBridge} diagramId="diagram-a" onClose={() => {}} />, container);
  await settle(); button("main.ino").click(); await settle();
}
describe("source inspection and editing", () => {
  it("previews Markdown by default and keeps edits through Source and Preview switches", async () => {
    await mount(); disk = "# Project guide";
    button("README.md").click(); await settle();
    expect(container.querySelector("article h1")?.textContent).toBe("Project guide");
    button("Source").click(); await settle();
    expect(editor.text).toBe("# Project guide");
    act(() => editor.change("# Updated draft"));
    button("Preview").click(); await settle();
    expect(container.querySelector("article h1")?.textContent).toBe("Updated draft");
    expect(request.mock.calls.filter(([req]) => req.action === "save")).toHaveLength(0);
    button("Source").click(); await settle();
    expect(editor.text).toBe("# Updated draft");
  });
  it("refreshes untouched files but retains local edits when external content changes", async () => {
    vi.useFakeTimers(); await mount();
    disk = "// external update"; version = "external-2";
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); }); await settle();
    expect(editor.text).toBe("// external update");
    act(() => editor.change("// retained draft"));
    disk = "// second external update"; version = "external-3";
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); }); await settle();
    expect(container.textContent).toContain("Changed on disk. Your draft is retained");
    expect(localStorage.getItem("jumperbench-code-draft:diagram-a:C:/project:main.ino")).toContain("// retained draft");
    expect(button("Save").disabled).toBe(true);
  });
  it("retains drafts across file switches and writes only after explicit Save", async () => {
    await mount(); expect(editor.text).toBe(disk);
    act(() => editor.change("// human draft"));
    expect(window.dispatchEvent(new Event("jumperbench-before-refresh", { cancelable: true }))).toBe(false);
    expect(request.mock.calls.filter(([req]) => req.action === "save")).toHaveLength(0);
    button("other.py").click(); await settle();
    button("main.ino").click(); await settle();
    expect(editor.text).toBe("// human draft");
    button("Save").click(); await settle();
    expect(disk).toBe("// human draft");
    expect(window.dispatchEvent(new Event("jumperbench-before-refresh", { cancelable: true }))).toBe(true);
    expect(container.textContent).toContain("main.ino · Saved");
    expect(localStorage.length).toBe(0);
  });
  it("retains a stale draft, rejects its save, and requires explicit discard before reload", async () => {
    await mount(); act(() => editor.change("// my changes"));
    disk = "// AI changed the file"; version = "external-v2";
    button("Save").click(); await settle();
    expect(container.textContent).toContain("File changed on disk");
    expect(disk).toBe("// AI changed the file");
    expect(editor.text).not.toBe(disk);
    button("Reload").click(); await settle();
    expect(container.textContent).toContain("Discard this draft");
    button("Discard & reload").click(); await settle();
    expect(editor.text).toBe(disk);
  });
  it("prevents editor keyboard events from reaching circuit shortcuts", async () => {
    await mount();
    const key = vi.fn(); document.addEventListener("keydown", key);
    container.querySelector("section")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    expect(key).not.toHaveBeenCalled(); document.removeEventListener("keydown", key);
  });
});
