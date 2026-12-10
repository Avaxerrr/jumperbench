import { z } from "zod";

const id = z.string().trim().min(1).max(128);
const pin = z.string().trim().min(1).max(256);
const seconds = z.number().finite().nonnegative().max(31 * 86400);
const positiveSeconds = seconds.positive();
// A clock at the supported horizon may schedule a full configured delay beyond it.
const futureSeconds = z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER);
const volts = z.number().finite().positive().max(1000);
const milliamps = z.number().finite().positive().max(1e9);
const resistance = z.number().finite().min(.001).max(1e6);
const EPS = 1e-9;
const sourceFields = { pinId: pin, returnPinId: pin, resistanceOhms: resistance.default(.1) };

export const PowerDeliveryOfferSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("fixed"), id, voltageV: volts.max(50), maxCurrentMa: milliamps.max(5000) }).strict(),
  z.object({ type: z.literal("adjustable"), id, minVoltageV: volts.max(50), maxVoltageV: volts.max(50),
    voltageStepV: volts.max(1), currentStepMa: milliamps.max(5000), maxCurrentMa: milliamps.max(5000) }).strict()
    .superRefine((offer, ctx) => { if (offer.minVoltageV >= offer.maxVoltageV) ctx.addIssue({ code: "custom", message: "An adjustable offer needs an ordered voltage range." }); }),
]);

const UsbPowerDeliverySchema = z.object({
  kind: z.literal("usb-pd"), ...sourceFields,
  initialAttached: z.boolean().default(true), defaultCurrentMa: milliamps.max(3000).default(500),
  cableMaxCurrentMa: milliamps.max(5000).default(3000), cableMaxVoltageV: volts.min(5).max(50).default(20),
  allowEpr: z.boolean().default(false), eprCable: z.boolean().default(false),
  offers: z.array(PowerDeliveryOfferSchema).min(1).max(32),
  attachDelaySeconds: seconds.default(.1), requestTimeoutSeconds: positiveSeconds.default(.05),
  transitionSeconds: seconds.default(.025), transitionTimeoutSeconds: positiveSeconds.default(.5),
  hardResetRecoverySeconds: positiveSeconds.default(.5), ppsKeepAliveSeconds: positiveSeconds.default(10),
  autoAccept: z.boolean().default(true), autoReady: z.boolean().default(true),
  overcurrentDelaySeconds: seconds.default(.005),
}).strict().superRefine((config, ctx) => {
  if (config.pinId === config.returnPinId) ctx.addIssue({ code: "custom", message: "A managed source needs distinct output and return contacts." });
  if (config.transitionTimeoutSeconds < config.transitionSeconds) ctx.addIssue({ code: "custom", message: "Transition timeout must cover the configured transition duration." });
  const seen = new Set<string>();
  for (const offer of config.offers) {
    if (seen.has(offer.id)) ctx.addIssue({ code: "custom", message: "Power offer IDs must be unique." });
    seen.add(offer.id);
    if ((offer.type === "fixed" ? offer.voltageV : offer.maxVoltageV) > 20 && !config.allowEpr) ctx.addIssue({ code: "custom", message: "Offers above20V require explicit EPR capability." });
  }
});

const PoeSchema = z.object({
  kind: z.literal("poe"), ...sourceFields,
  initialConnected: z.boolean().default(false), signatureOhms: z.number().finite().min(1).max(1e9).default(24900),
  classes: z.array(z.object({ id, powerMw: z.number().finite().positive().max(1000000) }).strict()).min(1).max(16),
  defaultClassId: id, voltageV: volts.max(100).default(48), maxCurrentMa: milliamps.default(1000),
  detectionSeconds: positiveSeconds.default(.01), classificationSeconds: positiveSeconds.default(.02),
  inrushSeconds: positiveSeconds.default(.1), inrushCurrentMa: milliamps.default(140),
  overcurrentDelaySeconds: seconds.default(.01), retrySeconds: positiveSeconds.default(.5),
  maintainPowerSeconds: positiveSeconds.default(.3), maintainCurrentMa: milliamps.default(10),
  automaticMps: z.boolean().default(false),
  mpsPulseCurrentMa: milliamps.default(12),mpsPulseSeconds:positiveSeconds.default(.075),mpsPeriodSeconds:positiveSeconds.default(.25),
}).strict().superRefine((config, ctx) => {
  if (config.pinId === config.returnPinId) ctx.addIssue({ code: "custom", message: "A managed source needs distinct output and return contacts." });
  const ids = config.classes.map(c => c.id);
  if (new Set(ids).size !== ids.length || !ids.includes(config.defaultClassId)) ctx.addIssue({ code: "custom", message: "PoE classes must have unique IDs and contain the selected default." });
  if(config.automaticMps&&(config.mpsPulseCurrentMa<config.maintainCurrentMa||config.mpsPulseSeconds>=config.mpsPeriodSeconds||config.mpsPeriodSeconds>=config.maintainPowerSeconds))ctx.addIssue({code:'custom',message:'AutomaticMPS needs a sufficient pulse, duty below100% and a period within maintain-power timeout.'});
});

const SourcePrioritySchema = z.object({ id, inputPathIds: z.array(id).min(1).max(32), sensePinId: pin, returnPinId: pin,
  minVoltageV: volts, maxVoltageV: volts }).strict();
const RailSchema = z.object({ id, converterIds: z.array(id).max(16).default([]), inputPathIds: z.array(id).max(32).default([]),
  dependsOn: z.array(id).max(32).default([]), delaySeconds: seconds.default(0), riseSeconds: seconds.default(0),
  powerGood: z.object({ pinId: pin, returnPinId: pin, minVoltageV: volts, maxVoltageV: volts, settleSeconds: seconds.default(0) }).strict().optional(),
}).strict();
const SequencerSchema = z.object({
  kind: z.literal("sequencer"), initialEnabled: z.boolean().default(true),
  sourcePriority: z.array(SourcePrioritySchema).max(16).default([]),
  rails: z.array(RailSchema).min(1).max(32), breakBeforeMakeSeconds: seconds.default(.001),
  shutdownStepSeconds: seconds.default(.001), powerGoodPollSeconds: positiveSeconds.default(.001),
  brownoutPolicy: z.enum(["restart", "latch-off"]).default("restart"),
}).strict().superRefine((config, ctx) => {
  const seen = new Set<string>(),priorityPaths=new Set<string>();
  for (const source of config.sourcePriority) {
    if (seen.has(source.id) || source.sensePinId === source.returnPinId || source.minVoltageV > source.maxVoltageV) ctx.addIssue({ code: "custom", message: "Priority inputs need unique IDs and valid sense ranges." });
    seen.add(source.id);
    for(const path of source.inputPathIds){if(priorityPaths.has(path))ctx.addIssue({code:'custom',message:'A priority path can belong to one source.'});priorityPaths.add(path);}
  }
  const rails = new Map(config.rails.map(rail => [rail.id, rail]));
  if (rails.size !== config.rails.length) ctx.addIssue({ code: "custom", message: "Sequencer rail IDs must be unique." });
  const converters = new Set<string>(), paths = new Set<string>();
  for (const rail of config.rails) {
    if (!rail.converterIds.length && !rail.inputPathIds.length) ctx.addIssue({ code: "custom", message: "A sequenced rail must control a converter or input path." });
    for (const converter of rail.converterIds) { if (converters.has(converter)) ctx.addIssue({ code: "custom", message: "A converter can belong to one sequencer rail." }); converters.add(converter); }
    for (const path of rail.inputPathIds) { if (paths.has(path)) ctx.addIssue({ code: "custom", message: "An input path can belong to one sequencer rail." }); paths.add(path); }
    for (const dependency of rail.dependsOn) if (!rails.has(dependency) || dependency === rail.id) ctx.addIssue({ code: "custom", message: "Rail dependencies must identify a different declared rail." });
    if (rail.powerGood && (rail.powerGood.minVoltageV > rail.powerGood.maxVoltageV || rail.powerGood.pinId === rail.powerGood.returnPinId)) ctx.addIssue({ code: "custom", message: "Power-good needs distinct contacts and an ordered voltage range." });
  }
  const visiting = new Set<string>(), visited = new Set<string>();
  const visit = (key: string): boolean => { if (visiting.has(key)) return false; if (visited.has(key)) return true;
    visiting.add(key); for (const dependency of rails.get(key)?.dependsOn ?? []) if (!visit(dependency)) return false;
    visiting.delete(key); visited.add(key); return true; };
  if (config.rails.some(rail => !visit(rail.id))) ctx.addIssue({ code: "custom", message: "Rail dependencies cannot form a cycle." });
});

/** Explicit logical protocol/sequence models. Timing defaults are configured
 * examples, not a claim of USB-IF/IEEE conformance or a fitted PMIC revision. */
export const PowerManagementSchema = z.discriminatedUnion("kind", [UsbPowerDeliverySchema, PoeSchema, SequencerSchema]);
export type PowerManagementInput = z.input<typeof PowerManagementSchema>;
export type PowerManagement = z.output<typeof PowerManagementSchema>;
export const PowerManagementCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["attach", "detach", "accept", "reject", "ps-ready", "hard-reset", "enter-epr", "exit-epr", "keep-alive", "mps", "enable", "disable", "clear-fault"]) }).strict(),
  z.object({ type: z.literal("request"), offerId: id, voltageV: volts.max(50), currentMa: milliamps.max(5000) }).strict(),
  z.object({ type: z.literal("classify"), classId: id }).strict(),
  z.object({ type: z.literal("fault"), reason: z.string().trim().min(1).max(512) }).strict(),
]);
export type PowerManagementCommand = z.output<typeof PowerManagementCommandSchema>;
const port = z.object({ offerId: id, voltageV: volts.max(50), currentMa: milliamps.max(5000) }).strict();
const stateCommon = { timeSeconds: seconds, phaseStartedSeconds: seconds, wasPowered: z.boolean().default(true), deadlineSeconds: futureSeconds.optional(), fault: z.string().max(512).optional(), log: z.array(z.string().max(512)).max(32).default([]) };
const PdStateSchema = z.object({ kind: z.literal("usb-pd"), ...stateCommon,
  phase: z.enum(["disconnected", "startup", "default", "requested", "transition", "contract", "recovery", "fault"]), attached: z.boolean(),
  contract: port.optional(), pending: port.optional(), eprEntered: z.boolean(), contractExpiresSeconds: futureSeconds.optional(), overloadSinceSeconds: seconds.optional(),
}).strict();
const PoeStateSchema = z.object({ kind: z.literal("poe"), ...stateCommon,
  phase: z.enum(["disconnected", "detection", "classification", "inrush", "powered", "fault"]), connected: z.boolean(),
  classId: id.optional(), lastMpsSeconds: seconds.optional(), overloadSinceSeconds: seconds.optional(),
  internalLoadMa:z.number().finite().nonnegative().max(1e9).default(0),mpsRequired:z.boolean().default(false),
}).strict();
const RailStateSchema = z.object({ phase: z.enum(["off", "waiting", "rising", "good"]), readySinceSeconds: seconds.optional(), enabledAtSeconds: seconds.optional(), goodAtSeconds: futureSeconds.optional(), powerGoodSinceSeconds: seconds.optional(), offAtSeconds: futureSeconds.optional() }).strict();
const SequenceStateSchema = z.object({ kind: z.literal("sequencer"), ...stateCommon,
  phase: z.enum(["off", "sequencing", "on", "shutting-down", "fault"]), enabled: z.boolean(), selectedSourceId: id.optional(),
  switchReadySeconds: futureSeconds.optional(), rails: z.record(id, RailStateSchema),
}).strict().superRefine((state, ctx) => { if (Object.keys(state.rails).length > 32) ctx.addIssue({ code: "custom", message: "At most32 rail states are supported." }); });
export const PowerManagementStateSchema = z.discriminatedUnion("kind", [PdStateSchema, PoeStateSchema, SequenceStateSchema]);
export type PowerManagementState = z.output<typeof PowerManagementStateSchema>;
type PdState = z.output<typeof PdStateSchema>; type PoeState = z.output<typeof PoeStateSchema>; type SequenceState = z.output<typeof SequenceStateSchema>;
type PdConfig = Extract<PowerManagement, { kind: "usb-pd" }>; type PoeConfig = Extract<PowerManagement, { kind: "poe" }>; type SequenceConfig = Extract<PowerManagement, { kind: "sequencer" }>;

export interface ManagedPowerSource { pinId: string; returnPinId: string; enabled: boolean; voltageV: number; maxCurrentMa: number; resistanceOhms: number; transitioning?: boolean }
export interface PowerManagementResult {
  state: PowerManagementState; source?: ManagedPowerSource;
  enabledConverterIds?: string[]; enabledInputPathIds?: string[]; converterScales?: Record<string, number>;
  issues: string[]; nextBoundarySeconds?: number;
  additionalLoadMa?:number;
}
const advanceInputSchema = z.object({ timeSeconds: seconds, powered: z.boolean(), commands: z.array(PowerManagementCommandSchema).max(128).default([]),
  sourceCurrentMa: z.number().finite().min(-1e9).max(1e9).optional(),
  pinVoltages: z.record(pin, z.number().finite().min(-1e6).max(1e6).nullable()).optional(),
}).strict();
export type PowerManagementAdvanceInput = z.input<typeof advanceInputSchema>;
const log = (state: PowerManagementState, message: string) => { state.log = [...state.log, message].slice(-32); };
const future = (now: number, candidates: Array<number | undefined>) => candidates.filter((t): t is number => t !== undefined && Number.isFinite(t) && t > now + EPS).sort((a, b) => a - b)[0];

export function createPowerManagementState(raw: PowerManagementInput,timeSeconds=0): PowerManagementState {
  const config = PowerManagementSchema.parse(raw), common = { timeSeconds: seconds.parse(timeSeconds), phaseStartedSeconds: timeSeconds, wasPowered:true, log: [] };
  if (config.kind === "usb-pd") return { kind: config.kind, ...common, phase: config.initialAttached ? "default" : "disconnected", attached: config.initialAttached, eprEntered: false };
  if (config.kind === "poe") return { kind: config.kind, ...common, phase: config.initialConnected ? "detection" : "disconnected", connected: config.initialConnected,
    internalLoadMa:0,mpsRequired:false,
    ...(config.initialConnected ? { deadlineSeconds: timeSeconds+config.detectionSeconds } : {}) };
  return { kind: config.kind, ...common, phase: "off", enabled: config.initialEnabled, rails: Object.fromEntries(config.rails.map(rail => [rail.id, { phase: "off" as const }])) };
}

function resetPd(state: PdState, phase: PdState["phase"], time: number) {
  state.phase = phase; state.phaseStartedSeconds = time; delete state.pending; delete state.contract;
  delete state.deadlineSeconds; delete state.contractExpiresSeconds; delete state.overloadSinceSeconds; delete state.fault; state.eprEntered = false;
}
function fault(state: PowerManagementState, reason: string, time: number) { state.phase = "fault"; state.phaseStartedSeconds = time; state.fault = reason; delete state.deadlineSeconds; log(state, reason); }
function pdOffer(config: PdConfig, request: { offerId: string; voltageV: number; currentMa: number }, eprEntered: boolean): string | undefined {
  const offer = config.offers.find(offer => offer.id === request.offerId);
  if (!offer) return "Requested power offer is not advertised.";
  if (request.currentMa > Math.min(offer.maxCurrentMa, config.cableMaxCurrentMa) + EPS) return "Requested current exceeds the advertised or cable current budget.";
  if (request.voltageV > config.cableMaxVoltageV + EPS) return "Requested voltage exceeds the declared cable voltage capability.";
  if (request.voltageV > 20 && (!config.allowEpr || !config.eprCable || !eprEntered)) return "An EPR request needs configured port/cable capability and entered EPR mode.";
  if (offer.type === "fixed") return Math.abs(offer.voltageV - request.voltageV) > EPS ? "Requested voltage does not match the fixed offer." : undefined;
  if (request.voltageV < offer.minVoltageV - EPS || request.voltageV > offer.maxVoltageV + EPS) return "Requested adjustable voltage is outside the advertised range.";
  const steps = (request.voltageV - offer.minVoltageV) / offer.voltageStepV, currentSteps = request.currentMa / offer.currentStepMa;
  if (Math.abs(steps - Math.round(steps)) > 1e-6 || Math.abs(currentSteps - Math.round(currentSteps)) > 1e-6) return "Requested adjustable voltage/current is not on an advertised step.";
  return undefined;
}
function pdReady(config: PdConfig, state: PdState, time: number) {
  if (!state.pending) return;
  state.contract = state.pending; delete state.pending; state.phase = "contract"; state.phaseStartedSeconds = time; delete state.deadlineSeconds;
  const offer = config.offers.find(offer => offer.id === state.contract!.offerId);
  if(offer?.type === "adjustable")state.contractExpiresSeconds=time+config.ppsKeepAliveSeconds;else delete state.contractExpiresSeconds;
  log(state, `PS_RDY: ${state.contract.voltageV}V / ${state.contract.currentMa}mA contract.`);
}
function acceptPd(config: PdConfig, state: PdState, time: number) {
  state.phase = "transition"; state.phaseStartedSeconds = time;
  state.deadlineSeconds = time + (config.autoReady ? config.transitionSeconds : config.transitionTimeoutSeconds); log(state, "Accept: power transition started.");
}
function advancePd(config: PdConfig, state: PdState, input: z.output<typeof advanceInputSchema>, issues: string[]) {
  const now = input.timeSeconds;
  for (let n = 0; n < 16 && state.deadlineSeconds !== undefined && state.deadlineSeconds <= now + EPS; n++) {
    const at = state.deadlineSeconds; delete state.deadlineSeconds;
    if (state.phase === "startup" || state.phase === "recovery") { state.phase = "default"; state.phaseStartedSeconds = at; log(state, "Default5V available."); }
    else if (state.phase === "requested") { state.phase = state.contract ? "contract" : "default"; delete state.pending; issues.push("Request response timed out; previous/default supply retained."); }
    else if (state.phase === "transition") {
      if (config.autoReady) pdReady(config, state, at);
      else { resetPd(state, "recovery", at); state.deadlineSeconds = at + config.hardResetRecoverySeconds; log(state, "Power transition timed out; hard reset recovery."); issues.push("Power transition timed out."); }
    }
  }
  if (state.contractExpiresSeconds !== undefined && state.contractExpiresSeconds <= now + EPS) {
    resetPd(state, "recovery", now); state.deadlineSeconds = now + config.hardResetRecoverySeconds;
    issues.push("Adjustable contract keep-alive expired; power removed for hard reset.");
  }
  for (const command of input.commands) {
    switch (command.type) {
      case "attach": resetPd(state, "startup", now); state.attached = true; state.deadlineSeconds = now + config.attachDelaySeconds; log(state, "Type-C attached."); break;
      case "detach": resetPd(state, "disconnected", now); state.attached = false; log(state, "Type-C detached; VBUS removed."); break;
      case "hard-reset": if (state.attached) { resetPd(state, "recovery", now); state.deadlineSeconds = now + config.hardResetRecoverySeconds; } break;
      case "enter-epr": if (state.attached && config.allowEpr && config.eprCable && config.cableMaxVoltageV > 20) state.eprEntered = true; else issues.push("EPR entry rejected by declared port/cable capability."); break;
      case "exit-epr": if ((state.contract?.voltageV??0)>20||(state.pending?.voltageV??0)>20) { resetPd(state, "recovery", now); state.deadlineSeconds = now + config.hardResetRecoverySeconds; } else state.eprEntered = false; break;
      case "request": {
        if (!["default", "contract"].includes(state.phase)) { issues.push("Power request ignored outside an attached ready state."); break; }
        const invalid = pdOffer(config, command, state.eprEntered); if (invalid) { issues.push(invalid); log(state, `Reject: ${invalid}`); break; }
        state.pending = { offerId: command.offerId, voltageV: command.voltageV, currentMa: command.currentMa }; state.phase = "requested"; state.phaseStartedSeconds = now;
        state.deadlineSeconds = now + config.requestTimeoutSeconds; log(state, `Request: ${command.offerId}.`); if (config.autoAccept) acceptPd(config, state, now); break;
      }
      case "accept": if (state.phase === "requested" && state.pending) acceptPd(config, state, now); else issues.push("Accept ignored without a pending request."); break;
      case "reject": if (state.phase === "requested") { delete state.pending; delete state.deadlineSeconds; state.phase = state.contract ? "contract" : "default"; log(state, "Request rejected; previous/default supply retained."); } else issues.push("Reject ignored without a pending request."); break;
      case "ps-ready": if (state.phase === "transition" && now + EPS >= state.phaseStartedSeconds + config.transitionSeconds) pdReady(config, state, now); else issues.push("PS_RDY ignored before an accepted, settled transition."); break;
      case "keep-alive": if (state.phase === "contract" && state.contractExpiresSeconds !== undefined) state.contractExpiresSeconds = now + config.ppsKeepAliveSeconds; else issues.push("Keep-alive ignored without an adjustable contract."); break;
      case "fault": fault(state, command.reason, now); break;
      case "clear-fault": if (state.phase === "fault") { resetPd(state, state.attached ? "startup" : "disconnected", now); if (state.attached) state.deadlineSeconds = now + config.attachDelaySeconds; } break;
      default: issues.push(`${command.type} is not a USB-PD command.`);
    }
    if(state.deadlineSeconds!==undefined&&state.deadlineSeconds<=now+EPS)advancePd(config,state,{...input,commands:[],sourceCurrentMa:undefined},issues);
  }
  const source = resolveManagementSource(config, state);
  if (source?.enabled && input.sourceCurrentMa !== undefined) {
    if (input.sourceCurrentMa > source.maxCurrentMa + EPS) {
      state.overloadSinceSeconds ??= now;
      if (now + EPS >= state.overloadSinceSeconds + config.overcurrentDelaySeconds) fault(state, "USB-PD current exceeded the configured contract/cable budget.", now);
    } else delete state.overloadSinceSeconds;
  }
}

function startPoe(config: PoeConfig, state: PoeState, time: number) {
  state.phase = "detection"; state.phaseStartedSeconds = time; state.deadlineSeconds = time + config.detectionSeconds;
  state.connected = true; delete state.fault; delete state.classId; delete state.lastMpsSeconds; delete state.overloadSinceSeconds;
}
function advancePoe(config: PoeConfig, state: PoeState, input: z.output<typeof advanceInputSchema>, issues: string[]) {
  const now = input.timeSeconds;
  for (let n = 0; n < 16 && state.deadlineSeconds !== undefined && state.deadlineSeconds <= now + EPS; n++) {
    const at = state.deadlineSeconds; delete state.deadlineSeconds;
    if (state.phase === "detection") {
      if (config.signatureOhms < 19000 || config.signatureOhms > 26500) { fault(state, "PoE detection signature is outside the configured19–26.5kΩ acceptance interval.", at); issues.push(state.fault!); }
      else { state.phase = "classification"; state.phaseStartedSeconds = at; state.deadlineSeconds = at + config.classificationSeconds; log(state, "PoE signature accepted."); }
    } else if (state.phase === "classification") { state.classId ??= config.defaultClassId; state.phase = "inrush"; state.phaseStartedSeconds = at; state.deadlineSeconds = at + config.inrushSeconds; log(state, `Class ${state.classId} allocated; inrush envelope started.`); }
    else if (state.phase === "inrush") { state.phase = "powered"; state.phaseStartedSeconds = at; state.lastMpsSeconds = at; log(state, "PoE power-good."); }
  }
  for (const command of input.commands) {
    switch (command.type) {
      case "attach": startPoe(config, state, now); break;
      case "detach": state.phase = "disconnected"; state.connected = false; state.phaseStartedSeconds = now; delete state.deadlineSeconds; delete state.classId; delete state.overloadSinceSeconds; delete state.lastMpsSeconds; delete state.fault; break;
      case "classify": if (state.phase !== "classification") issues.push("Classification ignored outside classification phase."); else if (!config.classes.some(c => c.id === command.classId)) { fault(state, "Requested PoE class is not configured at the source.", now); issues.push(state.fault!); } else state.classId = command.classId; break;
      case "mps": if (state.phase === "powered") state.lastMpsSeconds = now; break;
      case "fault": fault(state, command.reason, now); break;
      case "clear-fault": if (state.phase === "fault" && state.connected && now + EPS >= state.phaseStartedSeconds + config.retrySeconds) startPoe(config, state, now); else issues.push("PoE retry is unavailable until the configured retry delay and connection."); break;
      default: issues.push(`${command.type} is not a PoE command.`);
    }
  }
  const source = resolveManagementSource(config, state);
  if (source?.enabled && input.sourceCurrentMa !== undefined && input.sourceCurrentMa > source.maxCurrentMa + EPS) {
    state.overloadSinceSeconds ??= now;
    if (now + EPS >= state.overloadSinceSeconds + config.overcurrentDelaySeconds) fault(state, "PoE demand exceeded the configured inrush/class/source budget.", now);
  } else delete state.overloadSinceSeconds;
  if (state.phase === "powered") {
    const externalCurrent=Math.max(0,(input.sourceCurrentMa??0)-state.internalLoadMa);
    state.mpsRequired=config.automaticMps&&externalCurrent<config.maintainCurrentMa;
    const cycle=(now-state.phaseStartedSeconds)/config.mpsPeriodSeconds,phase=cycle-Math.floor(cycle+EPS);
    const pulse=state.mpsRequired&&phase*config.mpsPeriodSeconds<config.mpsPulseSeconds-EPS;
    state.internalLoadMa=pulse?config.mpsPulseCurrentMa:0;
    if(state.mpsRequired){const start=state.phaseStartedSeconds+Math.floor(cycle+EPS)*config.mpsPeriodSeconds;
      state.lastMpsSeconds=Math.max(state.lastMpsSeconds??state.phaseStartedSeconds,start+Math.min(config.mpsPulseSeconds,Math.max(0,now-start)));}
    if (pulse || externalCurrent >= config.maintainCurrentMa) state.lastMpsSeconds = now;
    if (now + EPS >= (state.lastMpsSeconds ?? state.phaseStartedSeconds) + config.maintainPowerSeconds) {
      fault(state, "PoE maintain-power signature expired; source disconnected.", now); issues.push(state.fault!);
    }
  }
  if(state.phase!=='powered'){state.internalLoadMa=0;state.mpsRequired=false;}
}

const blankRails = (config: SequenceConfig) => Object.fromEntries(config.rails.map(rail => [rail.id, { phase: "off" as const }]));
const sensed = (input: z.output<typeof advanceInputSchema>, pinId: string, returnPinId: string): number | undefined => {
  const a = input.pinVoltages?.[pinId], b = input.pinVoltages?.[returnPinId]; return a === undefined || a === null || b === undefined || b === null ? undefined : a - b;
};
function advanceSequence(config: SequenceConfig, state: SequenceState, input: z.output<typeof advanceInputSchema>, issues: string[]) {
  const now = input.timeSeconds;
  for (const command of input.commands) {
    if (command.type === "enable") state.enabled = true;
    else if (command.type === "disable") state.enabled = false;
    else if (command.type === "fault") fault(state, command.reason, now);
    else if (command.type === "clear-fault") { delete state.fault; state.phase = "off"; state.rails = blankRails(config); delete state.selectedSourceId; delete state.switchReadySeconds; }
    else issues.push(`${command.type} is not a sequencer command.`);
  }
  if (state.phase === "fault") { state.rails = blankRails(config); delete state.selectedSourceId; return; }
  const source = config.sourcePriority.find(source => { const v = sensed(input, source.sensePinId, source.returnPinId); return v !== undefined && v >= source.minVoltageV && v <= source.maxVoltageV; });
  const supplyAvailable = config.sourcePriority.length === 0 || !!source;
  if (state.enabled && !supplyAvailable) {
    if (config.brownoutPolicy === "latch-off" && state.phase !== "off") { fault(state, "Sequencer lost all declared input sources.", now); issues.push(state.fault!); }
    else state.phase = "off";
    state.rails = blankRails(config); delete state.selectedSourceId; delete state.switchReadySeconds; return;
  }
  if (!state.enabled) {
    if (state.phase !== "off" && state.phase !== "shutting-down") {
      state.phase = "shutting-down"; state.phaseStartedSeconds = now;
      const order = topologicalRails(config).reverse(); order.forEach((rail, index) => { state.rails[rail.id]!.offAtSeconds = now + (index + 1) * config.shutdownStepSeconds; });
    }
    for (const rail of Object.values(state.rails)) if (rail.offAtSeconds !== undefined && now + EPS >= rail.offAtSeconds) { rail.phase = "off"; delete rail.offAtSeconds; }
    if (Object.values(state.rails).every(rail => rail.phase === "off")) { state.phase = "off"; delete state.selectedSourceId; }
    return;
  }
  if (state.phase === "shutting-down") { state.rails = blankRails(config); state.phase = "off"; }
  if (config.sourcePriority.length && source?.id !== state.selectedSourceId) {
    state.rails = blankRails(config); if(source)state.selectedSourceId=source.id;else delete state.selectedSourceId; state.switchReadySeconds = now + config.breakBeforeMakeSeconds;
    state.phase = "sequencing"; state.phaseStartedSeconds = now; log(state, `Selected input ${source?.id}; break-before-make.`);
  }
  if (state.phase === "off") { state.phase = "sequencing"; state.phaseStartedSeconds = now; state.switchReadySeconds = now; }
  if (state.switchReadySeconds !== undefined && now + EPS < state.switchReadySeconds) return;
  const readyAt = state.switchReadySeconds ?? state.phaseStartedSeconds;
  for (const rail of topologicalRails(config)) {
    const r = state.rails[rail.id]!;
    const dependencies = rail.dependsOn.map(id => state.rails[id]!);
    if (dependencies.some(d => d.phase !== "good")) { state.rails[rail.id] = { phase: "off" }; continue; }
    if (r.phase === "off") { r.phase = "waiting"; r.readySinceSeconds = Math.max(readyAt, ...dependencies.map(d => d.goodAtSeconds ?? now)); }
    if (r.phase === "waiting" && now + EPS >= r.readySinceSeconds! + rail.delaySeconds) { r.phase = "rising"; r.enabledAtSeconds = r.readySinceSeconds! + rail.delaySeconds; }
    if ((r.phase === "rising" || r.phase === "good") && now + EPS >= r.enabledAtSeconds! + rail.riseSeconds) {
      if (rail.powerGood) {
        const v = sensed(input, rail.powerGood.pinId, rail.powerGood.returnPinId);
        if (v === undefined || v < rail.powerGood.minVoltageV || v > rail.powerGood.maxVoltageV) {
          delete r.powerGoodSinceSeconds; if (r.phase === "good") { r.phase = "rising"; delete r.goodAtSeconds; issues.push(`${rail.id}: power-good lost; dependent rails disabled.`); }
          continue;
        }
        r.powerGoodSinceSeconds ??= now;
        if (now + EPS < r.powerGoodSinceSeconds + rail.powerGood.settleSeconds) continue;
        r.goodAtSeconds = r.powerGoodSinceSeconds + rail.powerGood.settleSeconds;
      } else r.goodAtSeconds = r.enabledAtSeconds! + rail.riseSeconds;
      r.phase = "good";
    }
  }
  state.phase = Object.values(state.rails).every(rail => rail.phase === "good") ? "on" : "sequencing";
}
function topologicalRails(config: SequenceConfig) {
  const result: SequenceConfig["rails"] = [], seen = new Set<string>(), byId = new Map(config.rails.map(rail => [rail.id, rail]));
  const visit = (id: string) => { if (seen.has(id)) return; seen.add(id); const rail = byId.get(id)!; for (const dependency of rail.dependsOn) visit(dependency); result.push(rail); };
  for (const rail of config.rails) visit(rail.id); return result;
}

/** A source appears only when explicitly authored as a PD/PoE boundary. Sequencers
 * gate existing conversion/paths and never create another source. */
function validateConfiguredState(config:PowerManagement,state:PowerManagementState):void {
 if(config.kind!==state.kind)throw new Error('Power-management state kind does not match the model.');
 if(config.kind==='usb-pd'&&state.kind==='usb-pd'){
  for(const request of [state.contract,state.pending])if(request){const issue=pdOffer(config,request,state.eprEntered);if(issue)throw new Error(`Power-management state violates configured offer: ${issue}`);}
  if(state.phase==='contract'&&!state.contract)throw new Error('A contract state needs its accepted offer.');
  if((state.phase==='requested'||state.phase==='transition')&&!state.pending)throw new Error('A negotiation state needs its pending request.');
 }
 if(config.kind==='poe'&&state.kind==='poe'&&state.classId!==undefined&&!config.classes.some(c=>c.id===state.classId))throw new Error('Power-management state class is not configured.');
 if(config.kind==='sequencer'&&state.kind==='sequencer'){
  if(Object.keys(state.rails).length!==config.rails.length||config.rails.some(rail=>!state.rails[rail.id]))throw new Error('Sequencer state rail IDs do not match the model.');
  if(state.selectedSourceId!==undefined&&!config.sourcePriority.some(source=>source.id===state.selectedSourceId))throw new Error('Sequencer selected source is not configured.');
  for(const rail of Object.values(state.rails))if((rail.phase==='rising'||rail.phase==='good')&&rail.enabledAtSeconds===undefined)throw new Error('An enabled rail needs its start time.');
 }
}
export function resolveManagementSource(raw: PowerManagementInput, rawState: PowerManagementState): ManagedPowerSource | undefined {
  const config = PowerManagementSchema.parse(raw), state = PowerManagementStateSchema.parse(rawState);
  validateConfiguredState(config,state);
  if (config.kind === "sequencer") return undefined;
  if (config.kind === "usb-pd" && state.kind === "usb-pd") {
    const enabled = state.attached && ["default", "requested", "transition", "contract"].includes(state.phase);
    return { pinId: config.pinId, returnPinId: config.returnPinId, enabled, voltageV: enabled ? state.contract?.voltageV ?? 5 : 0,
      maxCurrentMa: Math.min(state.contract?.currentMa ?? config.defaultCurrentMa, config.cableMaxCurrentMa), resistanceOhms: config.resistanceOhms, transitioning: state.phase === "transition" };
  }
  if (config.kind === "poe" && state.kind === "poe") {
    const enabled = state.phase === "inrush" || state.phase === "powered";
    const ramp = state.phase === "inrush" ? Math.min(1, Math.max(0, (state.timeSeconds - state.phaseStartedSeconds) / config.inrushSeconds)) : 1;
    const allocation = config.classes.find(c => c.id === (state.classId ?? config.defaultClassId))!.powerMw;
    return { pinId: config.pinId, returnPinId: config.returnPinId, enabled, voltageV: enabled ? config.voltageV * ramp : 0,
      maxCurrentMa: Math.min(config.maxCurrentMa, allocation / config.voltageV, state.phase === "inrush" ? config.inrushCurrentMa : Infinity), resistanceOhms: config.resistanceOhms, transitioning: state.phase === "inrush" };
  }
  return undefined;
}

export function advancePowerManagement(raw: PowerManagementInput, previous: PowerManagementState | undefined, rawInput: PowerManagementAdvanceInput): PowerManagementResult {
  const config = PowerManagementSchema.parse(raw), input = advanceInputSchema.parse(rawInput);
  let state = PowerManagementStateSchema.parse(previous ?? createPowerManagementState(config));
  validateConfiguredState(config,state);
  if (input.timeSeconds < state.timeSeconds - EPS) throw new Error("Power-management clock must be monotonic.");
  if(input.powered&&!state.wasPowered)state=createPowerManagementState(config,input.timeSeconds);
  const issues: string[] = [];
  if (!input.powered) {
    state = createPowerManagementState(config);
    if (state.kind === "usb-pd") { resetPd(state, "disconnected", input.timeSeconds); state.attached = false; }
    else if (state.kind === "poe") { state.phase = "disconnected"; state.connected = false; delete state.deadlineSeconds; }
    else { state.phase = "off"; state.enabled = false; }
    state.wasPowered=false;
  } else if (config.kind === "usb-pd" && state.kind === "usb-pd") advancePd(config, state, input, issues);
  else if (config.kind === "poe" && state.kind === "poe") advancePoe(config, state, input, issues);
  else if (config.kind === "sequencer" && state.kind === "sequencer") {
    const sequenceState=state;
    if (Object.keys(sequenceState.rails).some(id => !config.rails.some(rail => rail.id === id)) || config.rails.some(rail => !sequenceState.rails[rail.id])) throw new Error("Sequencer state rail IDs do not match the model.");
    advanceSequence(config, state, input, issues);
  }
  state.timeSeconds = input.timeSeconds;
  if (state.fault && !issues.includes(state.fault)) issues.push(state.fault);
  return {...resolvePowerManagement(config,state),issues};
}

/** Readout/gating never advances a clock or re-evaluates absent measurements. */
export function resolvePowerManagement(raw:PowerManagementInput,rawState:PowerManagementState):PowerManagementResult {
  const config=PowerManagementSchema.parse(raw),state=PowerManagementStateSchema.parse(rawState);
  validateConfiguredState(config,state);
  const now=state.timeSeconds;
  const result: PowerManagementResult = { state, issues:state.fault?[state.fault]:[], source: resolveManagementSource(config, state) };
  if (config.kind === "usb-pd" && state.kind === "usb-pd") result.nextBoundarySeconds = future(now, [state.deadlineSeconds, state.contractExpiresSeconds, state.overloadSinceSeconds === undefined ? undefined : state.overloadSinceSeconds + config.overcurrentDelaySeconds]);
  else if (config.kind === "poe" && state.kind === "poe") result.nextBoundarySeconds = future(now, [state.deadlineSeconds, state.phase === "powered" && !config.automaticMps ? (state.lastMpsSeconds ?? state.phaseStartedSeconds) + config.maintainPowerSeconds : undefined, state.overloadSinceSeconds === undefined ? undefined : state.overloadSinceSeconds + config.overcurrentDelaySeconds]);
  else if (config.kind === "sequencer" && state.kind === "sequencer") {
    const sequenceState=state;
    const enabledRails = config.rails.filter(rail => ["rising", "good"].includes(sequenceState.rails[rail.id]!.phase));
    result.enabledConverterIds = enabledRails.flatMap(rail => rail.converterIds);
    const selected = config.sourcePriority.find(source => source.id === state.selectedSourceId);
    result.enabledInputPathIds = [...(state.phase !== "fault" && state.phase !== "off" && now + EPS >= (state.switchReadySeconds ?? 0) ? selected?.inputPathIds ?? [] : []), ...enabledRails.flatMap(rail => rail.inputPathIds)];
    result.converterScales = Object.fromEntries(enabledRails.flatMap(rail => rail.converterIds.map(id => [id, rail.riseSeconds === 0 ? 1 : Math.min(1, Math.max(0, (now - sequenceState.rails[rail.id]!.enabledAtSeconds!) / rail.riseSeconds))])));
    result.nextBoundarySeconds = future(now, [state.switchReadySeconds, ...config.rails.flatMap(rail => {
      const r = state.rails[rail.id]!;
      return [r.phase === "waiting" ? r.readySinceSeconds! + rail.delaySeconds : undefined,
        r.phase === "rising" ? r.enabledAtSeconds! + rail.riseSeconds : undefined,
        r.phase === "rising" && rail.powerGood ? now + config.powerGoodPollSeconds : undefined,
        r.powerGoodSinceSeconds !== undefined && rail.powerGood ? r.powerGoodSinceSeconds + rail.powerGood.settleSeconds : undefined, r.offAtSeconds];
    })]);
  }
  if(config.kind==='poe'&&state.kind==='poe'&&state.phase==='powered'){
    result.additionalLoadMa=state.internalLoadMa;
    if(state.mpsRequired){const cycles=Math.floor((now-state.phaseStartedSeconds)/config.mpsPeriodSeconds+EPS),start=state.phaseStartedSeconds+cycles*config.mpsPeriodSeconds;
      result.nextBoundarySeconds=future(now,[result.nextBoundarySeconds,start+config.mpsPulseSeconds,start+config.mpsPeriodSeconds,(state.lastMpsSeconds??state.phaseStartedSeconds)+config.maintainPowerSeconds]);}
  }
  return result;
}

export function powerManagementPinReferences(raw: PowerManagementInput): string[] {
  const config = PowerManagementSchema.parse(raw);
  return config.kind === "sequencer" ? [...new Set([...config.sourcePriority.flatMap(source => [source.sensePinId, source.returnPinId]), ...config.rails.flatMap(rail => rail.powerGood ? [rail.powerGood.pinId, rail.powerGood.returnPinId] : [])])] : [config.pinId, config.returnPinId];
}
export function powerManagementControlledIds(raw: PowerManagementInput): { converterIds: string[]; inputPathIds: string[] } {
  const config = PowerManagementSchema.parse(raw);
  return config.kind !== "sequencer" ? { converterIds: [], inputPathIds: [] } : { converterIds: config.rails.flatMap(rail => rail.converterIds), inputPathIds: [...new Set([...config.rails.flatMap(rail => rail.inputPathIds), ...config.sourcePriority.flatMap(source => source.inputPathIds)])] };
}

/** Does not mutate the authored profile. Unmanaged paths and stages retain their
 * original behavior; managed outputs are gated/scaled by the resolved state. */
export function applyPowerManagement<T extends { management?: PowerManagementInput; converters?: Array<{ id: string; enabled?: boolean; output: { voltageV: number } }>; inputPaths?: Array<{ id: string }> }>(profile: T, state: PowerManagementState | undefined, result?: PowerManagementResult): T {
  if (!profile.management || profile.management.kind !== "sequencer") return profile;
  const resolved = result ?? resolvePowerManagement(profile.management,state??createPowerManagementState(profile.management));
  const controlled = powerManagementControlledIds(profile.management), enabled = new Set(resolved.enabledConverterIds), paths = new Set(resolved.enabledInputPathIds);
  return { ...profile,
    converters: profile.converters?.map(stage => controlled.converterIds.includes(stage.id) ? { ...stage, enabled: stage.enabled !== false && enabled.has(stage.id), output: { ...stage.output, voltageV: stage.output.voltageV * (resolved.converterScales?.[stage.id] ?? 1) } } : stage),
    inputPaths: profile.inputPaths?.filter(path => !controlled.inputPathIds.includes(path.id) || paths.has(path.id)),
  };
}
