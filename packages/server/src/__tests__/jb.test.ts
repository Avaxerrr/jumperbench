import { afterEach, expect, it, vi } from "vitest";

// Stop at the shared launcher so these tests never open an OS browser.
vi.mock("../launcher.js", () => ({}));
const original = process.argv;

afterEach(() => {
  process.argv = original;
  vi.resetModules();
});

it.each([
  { args: [], expected: ["open"] },
  { args: ["--no-browser", "--port", "0"], expected: ["open", "--no-browser", "--port", "0"] },
  { args: ["--data-dir", "my projects"], expected: ["open", "--data-dir", "my projects"] },
  ...["--help", "-h", "open", "mcp", "doctor", "shortcut", "rollback"].map(command =>
    ({ args: [command], expected: [command] })),
])("routes jb $args through the installed launcher", async ({ args, expected }) => {
  process.argv = [process.execPath, "jb", ...args];
  await import("../jb.js");
  expect(process.argv.slice(2)).toEqual(expected);
});
