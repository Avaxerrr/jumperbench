import { z } from "zod";
import type { NormalizedBoard, NormalizedPin } from "./schema.js";
import { BatteryModelSchema, ConverterCharacteristicsSchema, StartupLoadSchema } from "./powerPhysics.js";
import {ChargerProfileSchema,BatteryProtectionProfileSchema} from './chargerModels.js';
import {PowerManagementSchema,powerManagementPinReferences,powerManagementControlledIds} from './powerManagement.js';

import {SignalDomainSchema} from "./signalDomains.js";

const text = (max: number) => z.string().trim().min(1).max(max);
const rating = z.number().finite().nonnegative().max(1e12);
const voltage = z.number().finite().positive().max(1e6);
const pinId = text(256);

/** Evidence describes the supplied data; it is not a certification of model accuracy. */
export const PowerProfileEvidenceSchema = z.object({
  basis: z.enum(["documented", "measured", "configured", "estimate"]),
  source: text(4096).optional(),
  conditions: text(4096).optional(),
  notes: text(4096).optional(),
}).strict().superRefine((evidence, ctx) => {
  if ((evidence.basis === "documented" || evidence.basis === "measured") && !evidence.source) {
    ctx.addIssue({ code: "custom", path: ["source"], message: "Documented or measured power data requires a source." });
  }
});

export const PowerLoadModelSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("unknown"), reason: text(4096) }).strict(),
  z.object({ type: z.literal("constant-current"), typicalMa: rating, peakMa: rating }).strict().superRefine((model, ctx) => {
    if (model.peakMa < model.typicalMa) ctx.addIssue({ code: "custom", path: ["peakMa"], message: "Peak current must be at least typical current." });
  }),
  z.object({ type: z.literal("resistance"), resistanceOhms: z.number().finite().min(1e-4).max(1e15) }).strict(),
  z.object({ type: z.literal("constant-power"), typicalMw: rating, peakMw: rating }).strict().superRefine((model, ctx) => {
    if (model.peakMw < model.typicalMw) ctx.addIssue({ code: "custom", path: ["peakMw"], message: "Peak power must be at least typical power." });
  }),
]);
export type PowerLoadModel = z.output<typeof PowerLoadModelSchema>;

export const PowerLoadProfileSchema = z.object({
  id: text(128),
  pinId,
  returnPinId: pinId,
  nominalVoltageV: voltage,
  minVoltageV: z.number().finite().nonnegative().max(1e6),
  maxVoltageV: voltage,
  model: PowerLoadModelSchema,
  startup: StartupLoadSchema.optional(),
}).strict().superRefine((load, ctx) => {
  if (load.pinId === load.returnPinId) ctx.addIssue({ code: "custom", path: ["returnPinId"], message: "Supply and return must be different terminals." });
  if (load.minVoltageV > load.maxVoltageV) ctx.addIssue({ code: "custom", path: ["maxVoltageV"], message: "Maximum voltage must be at least minimum voltage." });
  if (load.nominalVoltageV < load.minVoltageV || load.nominalVoltageV > load.maxVoltageV) ctx.addIssue({ code: "custom", path: ["nominalVoltageV"], message: "Nominal voltage must fall within the valid operating range." });
});
export type PowerLoadProfile = z.output<typeof PowerLoadProfileSchema>;

export const PowerProfileModeSchema = z.object({
  id: text(128), label: text(256).optional(), loads: z.array(PowerLoadProfileSchema).min(1).max(64),
}).strict().superRefine((mode, ctx) => {
  const ids = new Set<string>();
  mode.loads.forEach((load, i) => {
    if (ids.has(load.id)) ctx.addIssue({ code: "custom", path: ["loads", i, "id"], message: "Load IDs must be unique within a mode." });
    ids.add(load.id);
  });
});

const common = {
  version: z.literal(1),
  label: text(256).optional(),
  evidence: PowerProfileEvidenceSchema.optional(),
};
const ReferencePowerProfileSchema = z.object({ ...common, kind: z.literal("reference"), reason: text(4096).optional() }).strict();
const modeFields = { selectedMode: text(128), modes: z.array(PowerProfileModeSchema).min(1).max(32) };
const validateModes = (profile: {selectedMode: string; modes: z.output<typeof PowerProfileModeSchema>[]}, ctx: z.RefinementCtx) => {
  const ids = new Set<string>();
  profile.modes.forEach((mode, i) => {
    if (ids.has(mode.id)) ctx.addIssue({ code: "custom", path: ["modes", i, "id"], message: "Operating mode IDs must be unique." });
    ids.add(mode.id);
  });
  const ports = (mode: z.output<typeof PowerProfileModeSchema>) => mode.loads.map(load => JSON.stringify([load.id, load.pinId, load.returnPinId])).sort().join("\n");
  const baseline = profile.modes[0];
  if (baseline) profile.modes.slice(1).forEach((mode, i) => {
    if (ports(mode) !== ports(baseline)) ctx.addIssue({ code: "custom", path: ["modes", i + 1, "loads"], message: "All operating modes must declare the same load IDs and supply/return terminals. Use an explicit zero-current or zero-power model for an off load." });
  });
  if (!ids.has(profile.selectedMode)) ctx.addIssue({ code: "custom", path: ["selectedMode"], message: "Selected operating mode does not exist." });
};
const LoadPowerProfileSchema = z.object({
  ...common, kind: z.literal("load"), selectedMode: text(128), modes: z.array(PowerProfileModeSchema).min(1).max(32),
}).strict().superRefine(validateModes);
const converterFields = {
  input: z.object({ pinId, returnPinId: pinId, minVoltageV: voltage, maxVoltageV: voltage }).strict(),
  output: z.object({ pinId, returnPinId: pinId, voltageV: voltage, maxCurrentMa: rating.positive().optional() }).strict(),
  /** Conversion-path efficiency; excludes quiescentMa when that is supplied separately. */
  efficiency: z.number().finite().min(1e-6).max(1),
  quiescentMa: rating.default(0),
  dropoutV: rating.default(0),
  dropoutBehavior: z.enum(["disable", "track-input"]).optional(),
  outputResistanceOhms: z.number().finite().min(1e-3).max(1e12).default(0.05),
  enabled: z.boolean().default(true),
  allowExternalSupply:z.boolean().optional(),
  topology: z.enum(["switching", "linear"]).default("switching"),
  characteristics: ConverterCharacteristicsSchema.optional(),
};
const validateConverter = (profile: {input:{pinId:string;returnPinId:string;minVoltageV:number;maxVoltageV:number};output:{pinId:string;returnPinId:string};topology?:string;dropoutBehavior?:string;characteristics?:{efficiencyCurve?:unknown;ripple?:unknown}}, ctx: z.RefinementCtx) => {
  if (profile.input.pinId === profile.input.returnPinId) ctx.addIssue({ code: "custom", path: ["input", "returnPinId"], message: "Input supply and return must be different terminals." });
  if (profile.output.pinId === profile.output.returnPinId) ctx.addIssue({ code: "custom", path: ["output", "returnPinId"], message: "Output supply and return must be different terminals." });
  if (profile.input.pinId === profile.output.pinId) ctx.addIssue({ code: "custom", path: ["output", "pinId"], message: "Converter input and output must use different supply terminals." });
  if (profile.input.minVoltageV > profile.input.maxVoltageV) ctx.addIssue({ code: "custom", path: ["input", "maxVoltageV"], message: "Maximum input voltage must be at least minimum input voltage." });
  if(profile.topology==="linear"&&profile.characteristics?.efficiencyCurve)ctx.addIssue({code:"custom",path:["characteristics","efficiencyCurve"],message:"Linear input current is Iout + Iq; a switching-efficiency curve is not applicable."});
  if(profile.topology==="linear"&&profile.characteristics?.ripple)ctx.addIssue({code:"custom",path:["characteristics","ripple"],message:"The buck switching-ripple approximation does not apply to a linear regulator."});
  if(profile.dropoutBehavior==="track-input"&&profile.topology!=="linear")ctx.addIssue({code:"custom",path:["dropoutBehavior"],message:"Input tracking is only a linear-dropout approximation."});
};
export const PowerConverterStageSchema = z.object({id: text(128), ...converterFields, evidence: PowerProfileEvidenceSchema.optional()}).strict().superRefine(validateConverter);
export type PowerConverterStage = z.output<typeof PowerConverterStageSchema>;
const ConverterPowerProfileSchema = z.object({ ...common, kind: z.literal("converter"), ...converterFields }).strict().superRefine(validateConverter);
export const PowerInputPathSchema = z.object({
  id: text(128), fromPinId: pinId, toPinId: pinId,
  forwardVoltageV: z.number().finite().nonnegative().max(1e6),
  resistanceOhms: z.number().finite().min(.001).max(1e6),
  enableBelow: z.object({pinId,returnPinId:pinId,voltageV:voltage}).strict().optional(),
}).strict();
const SystemPowerProfileModeSchema=PowerProfileModeSchema.safeExtend({loads:z.array(PowerLoadProfileSchema).max(64)});
const SystemPowerProfileSchema = z.object({ ...common, kind: z.literal("system"), ...modeFields,
  modes:z.array(SystemPowerProfileModeSchema).min(1).max(32),
  charger:ChargerProfileSchema.optional(),
  protection:BatteryProtectionProfileSchema.optional(),
  management:PowerManagementSchema.optional(),
  signalDomains:z.array(SignalDomainSchema).max(32).optional(),
  converters: z.array(PowerConverterStageSchema).max(16).default([]),
  connections: z.array(z.object({fromPinId: pinId, toPinId: pinId, resistanceOhms: z.number().finite().min(1e-4).max(1e6).default(.1)}).strict()).max(128).default([]),
  inputPaths: z.array(PowerInputPathSchema).max(32).optional(),
  usbSource: z.object({pinId,returnPinId:pinId,voltageV:voltage,resistanceOhms:z.number().finite().min(.001).max(1e6),maxCurrentMa:rating.positive().optional()}).strict().optional(),
  exclusiveInputs:z.array(z.array(pinId).min(1).max(32)).min(2).max(16).optional(),
  logic: z.object({ supplyPinId: pinId, returnPinId: pinId, minVoltageV: voltage, maxVoltageV: voltage,
    outputResistanceOhms: z.number().finite().min(.001).max(1e6).default(25) }).strict().optional(),
}).strict().superRefine((profile, ctx) => {
  validateModes(profile, ctx);
  const domainPins=new Set<string>();
  profile.signalDomains?.forEach((domain,i)=>domain.pinIds.forEach((id,j)=>{if(domainPins.has(id))ctx.addIssue({code:"custom",path:["signalDomains",i,"pinIds",j],message:"A signal contact can belong to only one domain."});domainPins.add(id);}));
  const ids=new Set<string>(), outputs=new Set<string>();
  profile.converters.forEach((stage,i)=>{if(ids.has(stage.id))ctx.addIssue({code:"custom",path:["converters",i,"id"],message:"Converter stage IDs must be unique."});
    if(outputs.has(stage.output.pinId))ctx.addIssue({code:"custom",path:["converters",i,"output","pinId"],message:"Converter outputs must use distinct terminals."}); ids.add(stage.id);outputs.add(stage.output.pinId);});
  if(profile.logic && (profile.logic.supplyPinId===profile.logic.returnPinId || profile.logic.minVoltageV>profile.logic.maxVoltageV))ctx.addIssue({code:"custom",path:["logic"],message:"Logic requires distinct supply/return pins and an ordered operating range."});
  profile.connections.forEach((connection,i)=>{if(connection.fromPinId===connection.toPinId)ctx.addIssue({code:"custom",path:["connections",i],message:"Internal connections require two distinct terminals."});});
  const pathIds=new Set<string>();
  profile.inputPaths?.forEach((path,i)=>{
    if(pathIds.has(path.id))ctx.addIssue({code:"custom",path:["inputPaths",i,"id"],message:"Input path IDs must be unique."});
    pathIds.add(path.id);
    if(path.fromPinId===path.toPinId)ctx.addIssue({code:"custom",path:["inputPaths",i],message:"Directional paths require distinct terminals."});
    if(path.enableBelow?.pinId===path.enableBelow?.returnPinId&&path.enableBelow)ctx.addIssue({code:"custom",path:["inputPaths",i,"enableBelow"],message:"Supply selection needs distinct sense and return contacts."});
  });
  if(profile.usbSource?.pinId===profile.usbSource?.returnPinId&&profile.usbSource)ctx.addIssue({code:"custom",path:["usbSource"],message:"USB source requires distinct contacts."});
  const inputs=new Set<string>();profile.exclusiveInputs?.forEach((group,i)=>group.forEach((id,j)=>{if(inputs.has(id))ctx.addIssue({code:'custom',path:['exclusiveInputs',i,j],message:'Exclusive input contacts must appear once.'});inputs.add(id);}));
  if(!profile.charger&&!profile.protection&&!profile.management&&profile.modes.some(mode=>!mode.loads.length))ctx.addIssue({code:'custom',path:['modes'],message:'Empty own-load modes require a charger, protection or managed power model.'});
  if(profile.management){const controlled=powerManagementControlledIds(profile.management);for(const id of controlled.converterIds)if(!profile.converters.some(stage=>stage.id===id))ctx.addIssue({code:'custom',path:['management'],message:`Unknown managed converter ${id}.`});for(const id of controlled.inputPathIds)if(!profile.inputPaths?.some(path=>path.id===id))ctx.addIssue({code:'custom',path:['management'],message:`Unknown managed input path ${id}.`});}
});
const BatteryPowerProfileSchema = z.object({...common,kind:z.literal("battery"),positivePinId:pinId,negativePinId:pinId,model:BatteryModelSchema}).strict().superRefine((profile,ctx)=>{
  if(profile.positivePinId===profile.negativePinId)ctx.addIssue({code:"custom",path:["negativePinId"],message:"Battery supply and return must be different terminals."});
});

/** An explicit profile is an aggregate electrical override, not an additional load on
 * top of the same board's internal model. External connected loads remain separate. */
export const PowerProfileSchema = z.discriminatedUnion("kind", [ReferencePowerProfileSchema, LoadPowerProfileSchema, ConverterPowerProfileSchema, SystemPowerProfileSchema, BatteryPowerProfileSchema]);
export type PowerProfileInput = z.input<typeof PowerProfileSchema>;
export type PowerProfile = z.output<typeof PowerProfileSchema>;

/** No heuristic profile is invented when a part supplies only pinout information. */
export function resolvePowerProfile(board: Pick<NormalizedBoard, "powerProfile">): PowerProfile | null {
  return board.powerProfile ?? null;
}

export function getPowerProfileLoads(board: Pick<NormalizedBoard, "powerProfile">): readonly PowerLoadProfile[] {
  const profile = resolvePowerProfile(board);
  return profile?.kind === "load" || profile?.kind === "system" ? profile.modes.find(mode => mode.id === profile.selectedMode)?.loads ?? [] : [];
}
export function getPowerProfileConverters(board: Pick<NormalizedBoard, "powerProfile">): readonly PowerConverterStage[] {
  const profile=resolvePowerProfile(board);
  return profile?.kind === "converter" ? [{...profile,id:"profile-output"}] : profile?.kind === "system" ? profile.converters : [];
}
export function getPowerProfileConverter(board: Pick<NormalizedBoard,"powerProfile">, id: string): PowerConverterStage | undefined {return getPowerProfileConverters(board).find(stage=>stage.id===id);}

/** Pin IDs are canonical local IDs: aliases are not silently substituted in stored profiles. */
export function validatePowerProfileForPins(
  profile: PowerProfile | PowerProfileInput | null | undefined,
  pins: readonly (string | Pick<NormalizedPin, "id" | "unused">)[],
): string[] {
  if (profile == null) return [];
  const parsed = PowerProfileSchema.safeParse(profile);
  if (!parsed.success) return parsed.error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`);
  const available = new Map(pins.map(pin => typeof pin === "string" ? [pin, false] as const : [pin.id, pin.unused] as const));
  const errors: string[] = [];
  const check = (id: string, context: string) => {
    if (!available.has(id)) errors.push(`${context} references missing terminal ${id}.`);
    else if (available.get(id)) errors.push(`${context} references unused terminal ${id}.`);
  };
  const value = parsed.data;
  if (value.kind === "load" || value.kind === "system") for (const mode of value.modes) for (const load of mode.loads) {
    check(load.pinId, `Mode ${mode.id} load ${load.id}`); check(load.returnPinId, `Mode ${mode.id} return ${load.id}`);
  }
  if (value.kind === "converter") {
    check(value.input.pinId, "Converter input"); check(value.input.returnPinId, "Converter input return");
    check(value.output.pinId, "Converter output"); check(value.output.returnPinId, "Converter output return");
  }
  if(value.kind === "system") {
    for(const domain of value.signalDomains??[])for(const id of [domain.supplyPinId,domain.returnPinId,...domain.pinIds])check(id,"Signal domain");
    if(value.management)for(const id of powerManagementPinReferences(value.management))check(id,'Power management');
    if(value.charger){for(const id of [value.charger.inputPinId,value.charger.returnPinId,value.charger.batteryPinId,value.charger.stat1PinId,value.charger.stat2PinId].filter((id):id is string=>!!id))check(id,'Charger');}
    if(value.protection){for(const id of [value.protection.batteryPinId,value.protection.returnPinId,value.protection.sensePinId,value.protection.chargeGatePinId,value.protection.dischargeGatePinId])check(id,'Protection controller');}
    for(const stage of value.converters) {check(stage.input.pinId,`Converter ${stage.id} input`);check(stage.input.returnPinId,`Converter ${stage.id} input return`);check(stage.output.pinId,`Converter ${stage.id} output`);check(stage.output.returnPinId,`Converter ${stage.id} output return`);}
    for(const connection of value.connections){check(connection.fromPinId,"Internal connection");check(connection.toPinId,"Internal connection");}
    for(const path of value.inputPaths??[]){check(path.fromPinId,`Input path ${path.id}`);check(path.toPinId,`Input path ${path.id}`);if(path.enableBelow){check(path.enableBelow.pinId,`Input path ${path.id} sense`);check(path.enableBelow.returnPinId,`Input path ${path.id} sense return`);}}
    if(value.usbSource){check(value.usbSource.pinId,"USB source");check(value.usbSource.returnPinId,"USB return");}
    for(const group of value.exclusiveInputs??[])for(const id of group)check(id,"Exclusive input group");
    if(value.logic){check(value.logic.supplyPinId,"Logic supply");check(value.logic.returnPinId,"Logic return");}
  }
  if(value.kind === "battery"){check(value.positivePinId,"Battery positive");check(value.negativePinId,"Battery negative");}
  return errors;
}
