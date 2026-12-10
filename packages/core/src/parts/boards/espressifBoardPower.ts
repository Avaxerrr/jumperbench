import type { BoardDatabaseEntry } from "../../database/types.js";
import type { PowerProfileInput } from "../../powerProfiles.js";

interface BoardPowerConfig {
  source: string;
  regulator: "linear" | "switching";
  regulatorName: string;
  regulatorSource?: string;
  main5v?: string;
  logic3v3?: string;
  ground?: string;
  usbPins?: string[];
  /** Total converter rating, never an assertion of remaining peripheral current. */
  regulatorMaxMa?: number;
  dropoutV?: number;
  usbDropV?: number;
  usbCopper?: boolean;
  conditions: string;
  unverifiedAssembly?: boolean;
  exclusiveHeaderSupply?: boolean;
}

/** Authored per-record board topology. Shared numeric defaults are explicit DC
 * assumptions; this never substitutes chip current for assembly consumption. */
export function attachEspressifBoardPower(board: BoardDatabaseEntry, config: BoardPowerConfig): void {
  const pins = Object.values(board.spec.pins ?? {}).flat().filter((pin): pin is Exclude<typeof pin, string> => typeof pin !== "string");
  const ground = config.ground ?? pins.find(pin => pin.role === "gnd")?.id;
  const main = config.main5v ?? pins.find(pin => pin.role === "power_5v")?.id;
  const logic = config.logic3v3 ?? pins.find(pin => pin.role === "power_3v3")?.id;
  if (!ground || !main || !logic) throw new Error(`Incomplete authored power terminals for ${board.id}`);
  const usbPins = config.usbPins ?? pins.filter(pin => pin.role === "usb_power").map(pin => pin.id);
  const connections = ["gnd", "power_5v", "power_3v3"].flatMap(role => {
    const peers = pins.filter(pin => pin.role === role && !pin.unused);
    return peers.slice(1).map(pin => ({ fromPinId: peers[0]!.id, toPinId: pin.id, resistanceOhms: .01 }));
  });
  if(config.usbCopper)for(const pinId of usbPins)connections.push({fromPinId:pinId,toPinId:main,resistanceOhms:.01});
  const unknown = (id: string, pinId: string, nominalVoltageV: number, reason: string) => ({
    id, pinId, returnPinId: ground, nominalVoltageV,
    minVoltageV: nominalVoltageV === 5 ? 4.3 : 3.0, maxVoltageV: nominalVoltageV === 5 ? 5.5 : 3.6,
    model: { type: "unknown" as const, reason },
  });
  const profile: PowerProfileInput = {
    version: 1, kind: "system", label: `${board.model} · supply paths and GPIO`,
    evidence: {
      basis: "estimate", source: config.source,
      conditions: `${board.revision}. ${config.conditions} USB/headroom path drops, 0.1Ω input paths, 0.05Ω regulator output resistance, GPIO output resistance of 25Ω and switching efficiency of 85% are editable DC approximations, not measured assembly values.`,
      notes: `${config.regulatorName} is represented as ${config.regulator} conversion. Regulator quiescent draw is included in the unknown auxiliary load, not assumed to be measured zero. A converter component's total rating is not spare peripheral capacity; board consumption, thermal derating, host/cable limits and GPIO aggregate limits require characterization. No firmware, charger, USB host/PD negotiation or reverse-regulator behavior is emulated.${config.unverifiedAssembly ? " This generic/cloned assembly has no exact identified manufacturer power schematic; verify its regulator and isolation before physical use." : ""}`,
    },
    selectedMode: "uncharacterized",
    modes: [{ id: "uncharacterized", label: "Firmware / assembly draw unspecified", loads: [
      unknown("logic-assembly", logic, 3.3, "Module/CPU, memory, radio and board indicators depend on firmware and fitted revision; whole-assembly draw at this rail has not been measured."),
      unknown("input-auxiliary", main, 5, "Input-side auxiliary, USB bridge/indicators and regulator quiescent draw are unspecified. Battery charging and omitted connectors are outside this model."),
    ] }],
    connections,
    converters: [{ id: "board-3v3", input: { pinId: main, returnPinId: ground, minVoltageV: 4.3, maxVoltageV: 5.5 },
      output: { pinId: logic, returnPinId: ground, voltageV: 3.3, ...(config.regulatorMaxMa === undefined ? {} : { maxCurrentMa: config.regulatorMaxMa }) },
      topology: config.regulator, efficiency: config.regulator === "linear" ? 1 : .85, quiescentMa: 0,
      ...(config.exclusiveHeaderSupply ? { allowExternalSupply: true } : {}),
      dropoutV: config.dropoutV ?? (config.regulator === "linear" ? .45 : .2), outputResistanceOhms: .05, enabled: true,
      evidence: { basis: "estimate", source: config.regulatorSource ?? config.source,
        conditions: `${config.regulatorName}; source establishes topology/component identity. Numeric losses/headroom remain configured approximations; uncharacterized quiescent demand stays in input-auxiliary.` },
    }],
    inputPaths: config.usbCopper ? [] : usbPins.map((pinId, index) => ({ id: `usb-input-${index + 1}`, fromPinId: pinId, toPinId: main,
      forwardVoltageV: config.usbDropV ?? .3, resistanceOhms: .1 })),
    ...(config.exclusiveHeaderSupply ? { exclusiveInputs: [usbPins, pins.filter(pin => pin.role === "power_5v" && !pin.unused).map(pin => pin.id), pins.filter(pin => pin.role === "power_3v3" && !pin.unused).map(pin => pin.id)] } : {}),
    ...(usbPins[0] ? { usbSource: { pinId: usbPins[0], returnPinId: ground, voltageV: 5, resistanceOhms: .1 } } : {}),
    logic: { supplyPinId: logic, returnPinId: ground, minVoltageV: 3.0, maxVoltageV: 3.6, outputResistanceOhms: 25 },
  };
  board.spec.powerProfile = profile;
  board.powerSupport = { scope: "dc", detail: "Board-specific power-input routing, 3.3V conversion and supplied GPIO are modeled. Own assembly consumption and auxiliary draw require characterization; numeric path/loss values are explicitly estimated.", sources: [config.source, ...(config.regulatorSource ? [config.regulatorSource] : [])] };
  board.profile.notes.unshift("The electrical system profile models the declared input paths, 3.3V conversion and GPIO supply. Own assembly draw remains unknown until operating conditions are characterized; inspect Electrical power profile for the exact assumptions.");
}
