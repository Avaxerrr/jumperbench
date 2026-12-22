import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  printerFileSchema, printerSettings, printerSettingsSchema, profileName,
  type PrinterProfile, type PrinterReply,
} from "@jumperbench/core";
import { atomicWrite } from "./cadWorker.js";
import type { DiagramStateStore } from "./store.js";

// Only nominal build envelopes vary. These presets do not claim machine calibration.
function preset(id: string, name: string, bed: number[]): PrinterProfile {
  return { id, name, builtin: true, settings: printerSettings({ bed }) };
}
const builtins = [
  preset("generic", "Generic FDM", [220, 220, 250]),
  preset("a1-mini", "Bambu Lab A1 mini", [180, 180, 180]),
  preset("a1", "Bambu Lab A1", [256, 256, 256]),
  preset("mk4s", "Original Prusa MK4S", [250, 210, 220]),
];
const id = z.string().min(1).max(64);
const version = z.int().nonnegative();
const stored = z.strictObject({
  version, defaultId: id,
  profiles: z.array(z.strictObject({ id: z.uuid(), name: profileName, settings: printerSettingsSchema })).max(100),
});
const write = { expectedVersion: version };
export const printerCommandSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list") }),
  z.strictObject({ op: z.literal("export"), id }),
  z.strictObject({ op: z.literal("save"), ...write, id: id.optional(), name: profileName, settings: printerSettingsSchema }),
  z.strictObject({ op: z.literal("duplicate"), ...write, id, name: profileName }),
  z.strictObject({ op: z.literal("import"), ...write, file: printerFileSchema, name: profileName.optional() }),
  z.strictObject({ op: z.literal("delete"), ...write, id }),
  z.strictObject({ op: z.literal("default"), ...write, id }),
]);

async function read(file: string): Promise<z.infer<typeof stored>> {
  try {
    return stored.parse(JSON.parse(await fs.readFile(file, "utf8")));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return { version: 0, defaultId: "generic", profiles: [] };
  }
}

function checkVersion(current: number, expected?: number) {
  if (expected !== undefined && current !== expected)
    throw Error("Printer profiles changed. Refresh the list before continuing.");
}

function find(profiles: PrinterProfile[], key: string) {
  const entry = profiles.find(p => p.id === key);
  if (!entry) throw Error("Unknown printer profile. Refresh the list.");
  return entry;
}

export async function printerProfiles(store: DiagramStateStore, diagramId: string, input: unknown): Promise<PrinterReply> {
  const req = printerCommandSchema.parse(input);
  const file = path.join(store.dataDirectory, "cad", "printer-profiles.json");
  // The store lock spans all circuits in the data directory, including other MCP processes.
  return store.withLockedSnapshot(diagramId, async () => {
    const state = await read(file);
    const list = () => [...builtins, ...state.profiles.map(p => ({ ...p, builtin: false }))];
    const result = (): PrinterReply => ({ ...state, profiles: list() });
    if (req.op === "list") return result();
    if (req.op === "export") {
      const { name, settings } = find(list(), req.id);
      return { ...result(), file: { format: "jumperbench-printer-1", name, settings } };
    }
    checkVersion(state.version, req.expectedVersion);
    let selectedId: string;
    if (req.op === "default") {
      selectedId = state.defaultId = find(list(), req.id).id;
    } else if (req.op === "delete") {
      if (find(list(), req.id).builtin) throw Error("Built-in profiles cannot be deleted.");
      state.profiles = state.profiles.filter(p => p.id !== req.id);
      if (state.defaultId === req.id) state.defaultId = "generic";
      selectedId = state.defaultId;
    } else {
      const target = req.op === "save" && req.id ? find(list(), req.id) : undefined;
      if (target?.builtin) throw Error("Duplicate a built-in profile before editing it.");
      const name = req.op === "import" ? req.name ?? req.file.name : req.name;
      const settings = req.op === "import" ? req.file.settings :
        req.op === "duplicate" ? find(list(), req.id).settings : req.settings;
      if (list().some(p => p.id !== target?.id && p.name.toLowerCase() === name.toLowerCase()))
        throw Error("That printer name is already in use. Choose another name.");
      selectedId = target?.id ?? randomUUID();
      const entry = { id: selectedId, name, settings };
      if (target) state.profiles[state.profiles.findIndex(p => p.id === selectedId)] = entry;
      else {
        if (state.profiles.length >= 100) throw Error("The printer library holds up to 100 custom profiles.");
        state.profiles.push(entry);
      }
    }
    state.version++;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await atomicWrite(file, JSON.stringify(state));
    return { ...result(), selectedId };
  });
}

export async function resolvePrinter(store: DiagramStateStore, diagramId: string,
  req: { profileId?: string; profile?: unknown; profileVersion?: number }) {
  if (req.profile !== undefined) {
    if (req.profileId || req.profileVersion !== undefined) throw Error("Choose a profile ID or inline settings.");
    return { profile: printerSettings(req.profile), printer: { name: "Custom settings" } };
  }
  const library = await printerProfiles(store, diagramId, { op: "list" });
  checkVersion(library.version, req.profileVersion);
  const { settings, id, name } = find(library.profiles, req.profileId ?? library.defaultId);
  return { profile: settings, printer: { id, name } };
}
