// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { FirmwareReply, FirmwareRequest } from "@jumperbench/core";
import type { JumperBenchBridge } from "../../bridge/types.js";
import { DeviceFirmwareModal } from "../DeviceFirmwareModal.js";
let root: HTMLDivElement | undefined;
afterEach(() => { if (root) { render(null, root); root.remove(); } localStorage.clear(); });
const settle = async () => { for (let n = 0; n < 4; n++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); }); };
const device = { chip: "esp32s3" as const, mac: "aa:bb:cc:dd:ee:ff", flashBytes: 16777216, description: "ESP32-S3 fixture" };
const button = (text: string) => [...root!.querySelectorAll("button")].find(el => el.textContent === text)!;
const choose = async (label: string, value: string) => {
  const select = root!.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  act(() => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
};
it("never installs, probes or flashes automatically and requires reviewed consent before starting", async () => {
  const request = vi.fn(async (req: FirmwareRequest): Promise<FirmwareReply> => {
    if (req.action === "status") return { ready: true, pythonAvailable: true, workspace: "C:/project" };
    if (req.action === "ports") return { ports: [{ path: "COM9", description: "Fixture" }] };
    if (req.action === "packages") return { packages: [{ path: "firmware/merged.bin", name: "Merged", board: "Fixture", backup: false }] };
    if (req.action === "catalog") return { releases: [] };
    if (req.action === "probe") return { job: { id: "probe", action: "probe", status: "succeeded", phase: "Board identified", logs: "", startedAt: "now", device } };
    if (req.action === "prepare") return { plan: { token: "review", action: req.operation!, port: "COM9", device, backupFirst: true, eraseAll: false, backupFolder: "C:/project/firmware/backups", sameBoardRestore: false } };
    if (req.action === "start") return { job: { id: "backup", action: "backup", status: "succeeded", phase: "Backup saved and verified", logs: "", startedAt: "now", device,
      backup: { path: "firmware/backups/timestamp/manifest.json", sha256: "abc", size: device.flashBytes } } };
    throw new Error("Unexpected request");
  });
  root = document.createElement("div"); document.body.append(root);
  render(<DeviceFirmwareModal diagramId="bench" bridge={{ deviceFirmware: request } as unknown as JumperBenchBridge} onClose={() => {}} />, root); await settle();
  expect(request.mock.calls.map(([req]) => req.action)).toEqual(["status", "ports", "packages", "catalog"]);
  expect(root.querySelector('[aria-label="Firmware environment"]')).toBeNull();
  expect(button("Connect board")).toBeDefined();
  button("Device settings…").click(); await settle();
  await choose("Device port", "COM9"); button("Identify for firmware operations").click(); await settle();
  await choose("Firmware environment", "custom");
  await choose("Firmware package", "firmware/merged.bin");
  expect([...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(el => el.parentElement?.textContent === "Back up current firmware before flashing")?.checked).toBe(true);
  button("Back up current firmware…").click(); await settle();
  expect(request.mock.calls.some(([req]) => req.action === "start")).toBe(false);
  expect(button("Create backup").disabled).toBe(true);
  const check = root.querySelector<HTMLInputElement>('.jb-device-review input[type="checkbox"]')!;
  act(() => { check.checked = true; check.dispatchEvent(new Event("change", { bubbles: true })); });
  button("Create backup").click(); await settle();
  expect(request.mock.calls.filter(([req]) => req.action === "start")).toHaveLength(1);
  expect(root.textContent).toContain("firmware/backups/timestamp/manifest.json");
});
it("offers tool setup as an explicit action when the private runtime is missing", async () => {
  const request = vi.fn(async (): Promise<FirmwareReply> => ({ ready: false, pythonAvailable: true, workspace: "C:/project", packages: [] }));
  root = document.createElement("div"); document.body.append(root);
  render(<DeviceFirmwareModal diagramId="bench" bridge={{ deviceFirmware: request } as unknown as JumperBenchBridge} onClose={() => {}} />, root); await settle();
  expect(button("Set up board tools").disabled).toBe(false);
  expect(button("Connect board").disabled).toBe(true);
});
it("stages a bundled environment for review with no automatic flash or backup requirement", async () => {
  const request = vi.fn(async (req: FirmwareRequest): Promise<FirmwareReply> => {
    if (req.action === "status") return { ready: true, pythonAvailable: true, workspace: "C:/project" };
    if (req.action === "ports") return { ports: [{ path: "COM9", description: "Fixture" }] };
    if (req.action === "packages") return { packages: [] };
    if (req.action === "catalog") return { releases: [{ id: "jb-stock", name: "JB stock", version: "0.1.0", board: "Fixture", minFlashBytes: 8388608, eraseAll: true, source: "bundled" }] };
    if (req.action === "probe") return { job: { id: "probe", action: "probe", status: "succeeded", phase: "Board identified", logs: "", startedAt: "now", device } };
    if (req.action === "stage") return { stagedPath: "firmware/releases/stock/manifest.json" };
    if (req.action === "prepare") return { plan: { token: "review", action: "flash", port: "COM9", device, backupFirst: req.backupFirst!, eraseAll: true, backupFolder: "backups", sameBoardRestore: false } };
    if (req.action === "start") return { job: { id: "installed", action: "flash", status: "succeeded", phase: "Firmware written and verified", logs: "", startedAt: "now", device } };
    throw new Error("Unexpected request");
  });
  root = document.createElement("div"); document.body.append(root);
  render(<DeviceFirmwareModal diagramId="bench" bridge={{ deviceFirmware: request } as unknown as JumperBenchBridge} onClose={() => {}} />, root); await settle();
  button("Device settings…").click(); await settle();
  expect(root.textContent).toContain("Ready to install: JB stock");
  await choose("Device port", "COM9"); button("Identify for firmware operations").click(); await settle();
  const backup = [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(el => el.parentElement?.textContent === "Back up current firmware before flashing")!;
  act(() => { backup.checked = false; backup.dispatchEvent(new Event("change", { bubbles: true })); });
  button("Review installation…").click(); await settle();
  expect(request.mock.calls.find(([r]) => r.action === "prepare")?.[0]).toMatchObject({ packagePath: "firmware/releases/stock/manifest.json", backupFirst: false });
  expect(request.mock.calls.some(([r]) => r.action === "start")).toBe(false);
  expect(button("Flash firmware").disabled).toBe(true);
  const consent = root.querySelector<HTMLInputElement>('.jb-device-review input[type="checkbox"]')!;
  act(() => { consent.checked = true; consent.dispatchEvent(new Event("change", { bubbles: true })); });
  button("Flash firmware").click(); await settle();
  expect(root.querySelector('[aria-label="Firmware environment"]')).toBeNull();
  expect(root.textContent).toContain("Firmware installed and verified");
  expect(button("Connect board")).toBeDefined();
});
