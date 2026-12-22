import { catalogFamilyOf, getCatalogVariantLabel } from "./catalogFamilies.js";
import type {SimulationInputState} from "../simulate.js";
import { matchPinProfile } from "../database/pinProfiles.js";
import type { BoardKind, BoardSpec, NormalizedBoard } from "../schema.js";
import type { ComponentDefinition, ComponentTemplate,PartPowerRail } from "./types.js";
import { BUILTIN_PARTS } from "./builtins.js";
import { listBoardDatabaseEntries, getBoardDatabaseEntry } from "../boardDatabase.js";
import { getPowerProfileSimulation } from "../powerProfileSimulation.js";
import { getPowerProfileConverters, getPowerProfileLoads } from "../powerProfiles.js";
import { batteryOpenCircuitVoltage } from "../powerPhysics.js";
export type CustomComponentDefinition = ComponentDefinition;
const definitions = new Map<string, ComponentDefinition>(BUILTIN_PARTS.map(def => [def.kind, def]));
const variants = new Map<string, ComponentTemplate>();
export const BUILTIN_BOARD_KIND_OPTIONS = BUILTIN_PARTS.map(def => ({ value: def.kind, label: def.label }));
export const COMPONENT_TEMPLATES: readonly ComponentTemplate[] = BUILTIN_PARTS.flatMap(def => def.templates ?? []);
export const DEFAULT_PINS_BY_KIND: Partial<Record<BoardKind, BoardSpec["pins"]>> = Object.fromEntries(BUILTIN_PARTS.filter(d => d.defaultPins).map(d => [d.kind, d.defaultPins]));
export const FRAMELESS_COMPONENT_KINDS = new Set<BoardKind>(BUILTIN_PARTS.filter(d => d.frameless).map(d => d.kind));
export const COMPACT_COMPONENT_KINDS = FRAMELESS_COMPONENT_KINDS;
/** Call before normalizing circuits. Built-ins use the same definitions in UI and server. */
export function registerComponent(def: ComponentDefinition, options: {
    replace?: boolean;
} = {}): void {
    if (!def.kind.trim() || !def.label.trim())
        throw new Error("Component kind and label are required");
    if (definitions.has(def.kind) && !options.replace)
        throw new Error(`Component kind already registered: ${def.kind}`);
    const seen = new Set<string>();
    const otherIds = new Set([...definitions.values()].filter(d => d.kind !== def.kind).flatMap(d => (d.templates ?? []).map(t => t.templateId)));
    for (const t of def.templates ?? []) {
        if (!t.templateId.trim() || seen.has(t.templateId) || otherIds.has(t.templateId) || variants.has(t.templateId))
            throw new Error(`Duplicate or empty template ID: ${t.templateId}`);
        seen.add(t.templateId);
    }
    definitions.set(def.kind, def);
    if (def.frameless)
        FRAMELESS_COMPONENT_KINDS.add(def.kind);
    else
        FRAMELESS_COMPONENT_KINDS.delete(def.kind);
}
export function registerComponentTemplate(template: ComponentTemplate): void {
    if (getAllComponentTemplates().some(t => t.templateId === template.templateId))
        throw new Error(`Template ID already registered: ${template.templateId}`);
    if (!template.templateId.trim())
        throw new Error("Template ID is required");
    variants.set(template.templateId, template);
}
export function getComponentDefinition(kind: string): ComponentDefinition | undefined { return definitions.get(kind); }
/** Retained for consumers of the original extension API. */
export const getCustomComponent = getComponentDefinition;
export function listComponentDefinitions(): ComponentDefinition[] { return [...definitions.values()]; }
export function getComponentKindOptions() { return listComponentDefinitions().map(d => ({ value: d.kind, label: d.label })); }
export function getDefaultPinsForKind(kind: BoardKind): BoardSpec["pins"] | undefined { return definitions.get(kind)?.defaultPins; }
export function isFramelessComponentKind(kind: BoardKind): boolean { return definitions.get(kind)?.frameless === true; }
export const isCompactComponentKind = isFramelessComponentKind;
/** One catalog for Add Part, Quick Add, exports and MCP. Keep historical template IDs. */
export function getAllComponentTemplates(): ComponentTemplate[] {
    const items = [...definitions.values()].flatMap(def => def.templates ?? []).concat([...variants.values()]);
    const represented = new Set(items.map(t => t.spec.template).filter(Boolean));
    for (const entry of listBoardDatabaseEntries()) {
        if (represented.has(entry.id))
            continue;
        const category = definitions.get(entry.spec.kind ?? "module")?.category ?? "module";
        items.push({ templateId: entry.id, category: entry.catalogCategory ??
            (category === "module" && entry.spec.visual === "ic-package" ? "ic" : category),
            label: entry.spec.name ?? entry.model, shortDesc: `${entry.manufacturer} · ${entry.spec.subtitle ?? entry.model}`,
            spec: { ...entry.spec, template: entry.id } });
    }
    return items;
}
/** Reference identity is separate from power coverage and dimensional accuracy. */
export function getCatalogReference(item: ComponentTemplate) {
    const db = getBoardDatabaseEntry(item.spec.template);
    const manufacturer = item.manufacturer ?? db?.manufacturer;
    const datasheetUrl = item.datasheetUrl ?? db?.datasheetUrl;
    return manufacturer && !/^generic\b/i.test(manufacturer) && datasheetUrl
      ? { manufacturer, datasheetUrl } : undefined;
}
export function getPartSearchText(item: ComponentTemplate): string {
    const db = getBoardDatabaseEntry(item.spec.template);
    const family = catalogFamilyOf(item.templateId);
    return [item.templateId, item.category, item.label, family?.label, family && getCatalogVariantLabel(item), item.shortDesc, item.spec.kind, item.spec.value, item.manufacturer,
        item.category === "ic" && "integrated circuit chip", getCatalogReference(item) ? "manufacturer" : "generic",
        item.spec.template, item.spec.subtitle, db?.manufacturer, db?.model, db?.revision, db?.sku,...(db?.searchTerms??[]),...(item.searchTerms??[])].filter(Boolean).join(" ").toLowerCase();
}
export function matchesPartSearch(text: string, terms: readonly string[], category?: string): boolean {
    return terms.every(term => category && (term === "ic" || term === "ics") ? category === "ic" : text.includes(term));
}
export function searchComponentTemplates(query = ""): ComponentTemplate[] {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return getAllComponentTemplates().filter(item => {
        if (!terms.length) return true;
        return matchesPartSearch(getPartSearchText(item), terms, item.category);
    });
}
export function getPartDefinition(board: Pick<NormalizedBoard, "kind" | "template">): ComponentDefinition | undefined {
    const base = definitions.get(board.kind);
    const overrides = getBoardDatabaseEntry(board.template)?.definition;
    const definition = overrides ? { ...base, kind: board.kind, label: base?.label ?? board.kind, ...overrides,
        controls: { ...base?.controls, ...overrides.controls },
        terminals: { ...base?.terminals, ...overrides.terminals },
        power: { ...base?.power, ...overrides.power },
    } : base;
    const profile = (board as Partial<NormalizedBoard>).powerProfile;
    if (!profile) return definition;
    const stages=getPowerProfileConverters({powerProfile:profile}), loads=getPowerProfileLoads({powerProfile:profile});
    const system=profile.kind === "system"?profile:undefined;
    const usb=Boolean(system&&definition?.power?.usb!==false&&(board as NormalizedBoard).pins?.some(pin=>pin.role==="usb_power"));
    const connections=()=>system?.connections.map(c=>[c.fromPinId,c.toPinId]as const)??[];
    const sources=():PartPowerRail[]=>{
      if(profile.kind==='battery')return[{pinId:profile.positivePinId,voltageV:batteryOpenCircuitVoltage(profile.model,profile.model.initialSoc),maxCurrentMa:profile.model.maxDischargeMa,railId:'battery'}];
      const result:PartPowerRail[]=stages.map(stage=>({pinId:stage.output.pinId,voltageV:stage.output.voltageV,maxCurrentMa:stage.output.maxCurrentMa,enabled:stage.enabled,railId:stage.id,label:stage.id}));
      if(system?.charger)result.push({pinId:system.charger.batteryPinId,voltageV:system.charger.model.regulationVoltageV,maxCurrentMa:system.charger.model.fastChargeMa,enabled:true,railId:'charger-output',label:'Charger output'});
      const management=system?.management;
      if(management&&management.kind!=='sequencer'){
        const pd=management.kind==='usb-pd';
        const voltageRanges=pd?[
          {min:5,max:5}, // The pre-contract/default USB boundary is always5V.
          ...management.offers.flatMap(offer=>{
            const limit=Math.min(management.cableMaxVoltageV,management.allowEpr&&management.eprCable?50:20);
            if(offer.type==='fixed')return offer.voltageV<=limit?[{min:offer.voltageV,max:offer.voltageV}]:[];
            const max=Math.min(offer.maxVoltageV,limit);return offer.minVoltageV<=max?[{min:offer.minVoltageV,max}]:[];
          }),
        ].filter((range,index,all)=>all.findIndex(other=>other.min===range.min&&other.max===range.max)===index).sort((a,b)=>a.min-b.min||a.max-b.max):undefined;
        result.push({pinId:management.pinId,voltageV:pd?5:management.voltageV,...(voltageRanges?{voltageRanges,voltageRange:{min:Math.min(...voltageRanges.map(range=>range.min)),max:Math.max(...voltageRanges.map(range=>range.max))}}:{}),maxCurrentMa:pd?management.defaultCurrentMa:management.maxCurrentMa,enabled:true,railId:'managed-source',label:pd?'Configured PD boundary':'Configured PoE boundary'});
      }
      return result;
    };
    return { ...(definition ?? { kind: board.kind, label: board.kind }), sharedSimulation: false,
        controls: {...Object.fromEntries(Object.entries(definition?.controls??{}).filter(([,value])=>value===false)),...(system?.logic&&definition?.controls?.gpio!==false?{gpio:true}:{}),...(usb&&definition?.controls?.usbPower!==false?{usbPower:true}:{})}, power: {
        dependentSources:undefined, liveConnections:undefined, usb, inputPins: [...new Set([...stages.map(stage=>stage.input.pinId),...loads.map(load=>load.pinId),...(system?.inputPaths??[]).map(path=>path.fromPinId),...(system?.usbSource?[system.usbSource.pinId]:[]),...(system?.charger?[system.charger.inputPinId]:[]),...(system?.protection?[system.protection.batteryPinId]:[])])], connections, shortConnections:connections,
        sources,
        returnPin: (_board,id)=>profile.kind==="battery"?profile.negativePinId:stages.find(stage=>stage.output.pinId===id)?.output.returnPinId??stages.find(stage=>stage.input.pinId===id)?.input.returnPinId??loads.find(load=>load.pinId===id)?.returnPinId??system?.charger?.returnPinId??system?.protection?.returnPinId??(system?.management&&system.management.kind!=='sequencer'?system.management.returnPinId:undefined)??system?.usbSource?.returnPinId??system?.logic?.returnPinId??null,
    } };
}
export function getPartCapabilities(board: Pick<NormalizedBoard, "kind" | "template">) {
    const def = getPartDefinition(board);
    const database = getBoardDatabaseEntry(board.template);
    const profile = (board as Partial<NormalizedBoard>).powerProfile;
    return { wiring: true, artwork: Boolean(def?.renderGlyph || def?.renderInlineGlyph || database?.spec.visual),
        properties: Boolean(def?.guide?.properties.length), trace: def?.trace || def?.bonds ? "internal" : "wires-only",
        simulation: profile ? profile.kind === "reference" ? "reference" : "profile-dc" : getPartSimulation(board) ? "model" : def?.sharedSimulation ? "shared-model" : typeof database?.electrical?.typicalMa === "number" ? "supply-load" : "unsupported",
        ...(profile ? { powerProfile: { kind: profile.kind, basis: profile.evidence?.basis ?? "configured", ...(profile.kind === "load" || profile.kind === "system" ? { selectedMode: profile.selectedMode } : {}) } } : {}),
        controls: def?.controls ?? {}, ...(def?.firmwareExport === false ? { firmwareExport: false } : {}), hardwareAdapter: database?.hardware?.adapterId ?? null } as const;
}
export function hasPartControl(board: string | Pick<NormalizedBoard, "kind" | "template">, control: keyof NonNullable<ComponentDefinition["controls"]>): boolean {
    return (typeof board === "string" ? definitions.get(board) : getPartDefinition(board))?.controls?.[control] === true;
}
export function getPartSimulation(board: Pick<NormalizedBoard, "kind" | "template">) {
    return getPowerProfileSimulation(board as NormalizedBoard) ?? getBoardDatabaseEntry(board.template)?.simulation ?? getPartDefinition(board)?.simulation;
}

export function getPartPowerSources(board: NormalizedBoard,input?:SimulationInputState,context?:{terminalConnected:(pinId:string,options?:{direct?:boolean})=>boolean}) {
    return getPartDefinition(board)?.power?.sources?.(board,input,context) ?? [];
}
export function getPartBonds(board: NormalizedBoard) {
    return getPartDefinition(board)?.bonds?.(board) ?? [];
}
export function isPartGpioPin(board: Pick<NormalizedBoard, "kind" | "template">, pin: { role: string; unused?: boolean; id?: string; label?: string; aliases?: string[] }): boolean {
    const profile = matchPinProfile(getBoardDatabaseEntry(board.template)?.profile.pins, pin);
    return !profile?.inputOnly && profile?.gpioOutput !== false && hasPartControl(board, "gpio") && !pin.unused && pin.role !== "gnd" && !pin.role.startsWith("power_") &&
        pin.role !== "usb_power" && pin.role !== "barrel_power";
}

/** One identity rule for built-ins, registered families and manufacturer board records. */
export function isPartController(board: Pick<NormalizedBoard, "kind" | "template">): boolean {
    return getPartDefinition(board)?.controller ?? (board.kind === "mcu" || getBoardDatabaseEntry(board.template)?.firmware !== undefined);
}
