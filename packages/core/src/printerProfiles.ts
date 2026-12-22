import { z } from "zod";

const dimension = z.number().min(10).max(2000);
const fields = z.strictObject({
  preset: z.enum(["pla", "petg", "abs"]), engine: z.enum(["auto", "builtin", "prusa"]),
  orientation: z.enum(["auto", "+x", "-x", "+y", "-y", "+z", "-z"]),
  bed: z.tuple([dimension, dimension, dimension]),
  nozzle: z.number().min(0.1).max(2), layerHeight: z.number().min(0.03).max(1),
  filamentDiameter: z.number().min(1).max(4), density: z.number().min(0.1).max(10),
  shrinkage: z.number().min(0).max(10), tolerance: z.number().min(0).max(10),
  infill: z.number().min(0).max(100), speed: z.number().min(1).max(500),
  overhangAngle: z.number().min(0).max(89), supports: z.boolean(), perimeters: z.int().min(1).max(20),
});
export type PrinterSettings = z.infer<typeof fields>;
const layerFits = (p: Partial<PrinterSettings>) => (p.layerHeight ?? 0.2) <= (p.nozzle ?? 0.4) * 0.8 + 1e-9;
const layerError = { path: ["layerHeight"], message: "Layer height exceeds 80% of nozzle diameter." };
export const printerSchema = fields.partial().refine(layerFits, layerError);
export const printerSettingsSchema = fields.refine(layerFits, layerError);
export const materialDefaults = {
  pla: { density: 1.24, shrinkage: 0.3 }, petg: { density: 1.27, shrinkage: 0.5 }, abs: { density: 1.04, shrinkage: 0.8 },
};

export function printerSettings(input: unknown = {}): PrinterSettings {
  const p = printerSchema.parse(input);
  return printerSettingsSchema.parse({
    preset: "pla", engine: "auto", orientation: "auto", bed: [220, 220, 250],
    nozzle: 0.4, layerHeight: 0.2, filamentDiameter: 1.75, tolerance: 0.2, infill: 20,
    speed: 50, overhangAngle: 45, supports: false, perimeters: 2,
    ...materialDefaults[p.preset ?? "pla"], ...p,
  });
}

export const profileName = z.string().trim().min(1).max(64).regex(/^[^\x00-\x1f\x7f]+$/);
export const printerFileSchema = z.strictObject({
  format: z.literal("jumperbench-printer-1"), name: profileName, settings: printerSettingsSchema,
});
export type PrinterFile = z.infer<typeof printerFileSchema>;
export interface PrinterProfile {
  id: string;
  name: string;
  settings: PrinterSettings;
  builtin: boolean;
}
export interface PrinterLibrary {
  version: number;
  defaultId: string;
  profiles: PrinterProfile[];
}
export type PrinterCommand =
  | { op: "list" }
  | { op: "export"; id: string }
  | { op: "save"; id?: string; name: string; settings: PrinterSettings; expectedVersion: number }
  | { op: "duplicate"; id: string; name: string; expectedVersion: number }
  | { op: "import"; file: PrinterFile; name?: string; expectedVersion: number }
  | { op: "default" | "delete"; id: string; expectedVersion: number };
export type PrinterReply = PrinterLibrary & { selectedId?: string; file?: PrinterFile };
