import type { BoardKind, BoardSpec, NormalizedBoard } from "./schema.js";
import type { PowerProfileInput } from "./powerProfiles.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";
import { getAllComponentTemplates, getPartDefinition } from "./parts/registry.js";

export type PowerSupportStatus = "modeled" | "estimated" | "reference" | "unknown";
export interface PowerSupport {
  /** A functional model whose declared demand still needs characterization. */
  uncharacterized?: boolean;
  status: PowerSupportStatus;
  label: string;
  detail: string;
  basis?: string;
  sources: string[];
  /** Complete implemented power scope under the stated assumptions, not hardware certification. */
  complete: boolean;
}
export interface PowerSupportPart {
  kind?: BoardKind; template?: string; catalogId?: string; powerProfile?: PowerProfileInput | null;
}

/** Electrical support describes implemented scope, never a claim of measured hardware accuracy. */
export function getPartPowerSupport(part: PowerSupportPart): PowerSupport {
  const preset = part.catalogId ? getAllComponentTemplates().find(item => item.templateId === part.catalogId) : undefined;
  const starter = preset?.spec;
  const database = getBoardDatabaseEntry(part.template ?? starter?.template ?? part.catalogId);
  const inherited: Partial<BoardSpec> = { ...starter, ...database?.spec };
  const kind = part.kind ?? inherited.kind ?? "module";
  const template = part.template ?? starter?.template ?? database?.id;
  const definition = getPartDefinition({ kind, template });
  const profile = part.powerProfile === null ? null : part.powerProfile ?? inherited.powerProfile;
  const scope = database?.powerSupport ?? definition?.power?.support;
  const sources = [...new Set([...(scope?.sources ?? []), ...(database?.datasheetUrl ? [database.datasheetUrl] : []),
    ...(preset?.datasheetUrl ? [preset.datasheetUrl] : [])])];
  if (profile?.evidence?.source) sources.unshift(profile.evidence.source);
  const base = { sources: [...new Set(sources)], complete: false };
  if(!profile&&scope?.scope==='partial-dc'){
    const characterized=definition?.power?.characterized?.(part as NormalizedBoard)??false;
    return {...base,status:'estimated',label:characterized?'Configured DC model':'Partial DC model',complete:characterized,uncharacterized:!characterized,basis:'configured',detail:scope.detail};
  }
  if (profile?.kind === "reference") return { ...base, status: "reference", label: "Wiring reference", basis: profile.evidence?.basis,
    detail: profile.reason ?? "Pinout and wiring reference; electrical consumption is unspecified." };
  if (profile) {
    const modeProfile = profile as PowerProfileInput & { modes?: Array<{ loads: Array<{ model: { type: string } }> }> };
    const selected = (modeProfile as { selectedMode?: string }).selectedMode;
    const loads = (modeProfile.modes as Array<{ id?: string; loads: Array<{ model: { type: string } }> }> | undefined)?.find(mode => mode.id === selected)?.loads ?? [];
    const unknown = loads.some(load => load.model.type === "unknown");
    const allUnknown = loads.length > 0 && loads.every(load => load.model.type === "unknown") && !(profile as { converters?: unknown[] }).converters?.length && !(profile as { logic?: unknown }).logic;
    if (allUnknown) return { ...base, status: "unknown", label: "Power unknown", basis: profile.evidence?.basis,
      detail: `Supply contacts and scenarios are declared, but consumption remains unknown. ${profile.evidence?.conditions ?? "Provide verified current data before interpreting a power total."}` };
    const estimated = profile.evidence?.basis === "estimate" || profile.evidence?.basis === "configured";
    return { ...base, complete: !unknown, status: estimated ? "estimated" : "modeled", label: unknown ? "Partial DC model" : estimated ? "Estimated DC" : "DC modeled",
      basis: profile.evidence?.basis ?? "configured",
      detail: `${unknown ? "Declared electrical paths are modeled, but some own-consumption data remains unknown. " : "Steady-state DC power model. "}${profile.evidence?.conditions ?? "Uses the entered supply, load and conversion parameters."} Firmware and switching transients are not executed.` };
  }
  if (scope?.scope === "reference" || scope?.scope === "passive-only" || database?.simulation && scope?.scope !== "dc") return {
    ...base, status: "reference", label: scope?.scope === "passive-only" || database?.simulation ? "Passive paths only" : "Wiring reference",
    detail: scope?.detail ?? "Documented contacts/passive bonds are represented; device operation and own-consumption are unspecified.",
  };
  if (scope?.scope === "ratings-only") return { ...base, status: "estimated", label: "Current estimate", basis: "estimate", detail: scope.detail };
  if (definition?.simulation || scope?.scope === "dc") return { ...base, complete: true, status: "modeled", label: "DC modeled", basis: "configured",
    detail: scope?.detail ?? "An implemented steady-state component model uses its configured properties. Physical tolerances, thermal limits and firmware behavior require separate validation." };
  if (database?.electrical?.typicalMa !== undefined || database?.electrical?.peakMa !== undefined || definition?.power?.draw || definition?.power?.loads) return {
    ...base, status: "estimated", label: "Current estimate", basis: database?.electrical?.ratingBasis ?? "estimate",
    detail: scope?.detail ?? "Legacy current/planning data exists, but is not a complete supply-conversion or measured assembly model. Inspect current assumptions and unknown power coverage.",
  };
  if (definition?.sharedSimulation && !definition.controller && kind !== "mcu") return { ...base, complete: true, status: "modeled", label: "DC modeled", basis: "configured",
    detail: "A shared steady-state source or conductive-path model uses configured properties; this does not establish hardware capacity, protection or battery chemistry behavior." };
  if (database) return { ...base, status: "reference", label: "Wiring reference",
    detail: "Manufacturer pinout and connection reference. No assembly-specific consumption/conversion model is supplied; source links do not imply measured current data." };
  return { ...base, status: "unknown", label: "Power unknown", detail: "No electrical consumption model is assigned. Configure a profile or use a supported component model; missing demand is not zero." };
}
