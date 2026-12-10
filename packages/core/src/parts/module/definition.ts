import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
import {managedModuleTemplates} from './managementTemplates.js';
export const definition: ComponentDefinition = {
    icon: PART_ICONS.module,
    kind: "module", label: "Generic Module", category: "module",
    frameless: false,
    templates: [...managedModuleTemplates,{
        templateId: "converter-buck-configured", category: "power", label: "Buck / step-down converter (configured)",
        searchTerms: ["stepdown", "step down", "dc-dc", "dcdc", "switching converter"],
        shortDesc: "Editable DC scenario · 12V to5V · configured loss/current assumptions",
        spec: { kind: "module", name: "Configured buck / step-down converter", subtitle: "Synthetic5V DC scenario · configure for your hardware", voltage: "5V",
            pins: { left: [{ id: "VIN", role: "power_vin", label: "VIN" }, { id: "GND", role: "gnd", label: "GND" }], right: [{ id: "VOUT", role: "other", label: "VOUT" }] },
            powerProfile: { version: 1, kind: "converter", topology: "switching", input: { pinId: "VIN", returnPinId: "GND", minVoltageV: 5.3, maxVoltageV: 24 },
                output: { pinId: "VOUT", returnPinId: "GND", voltageV: 5, maxCurrentMa: 1000 }, efficiency: .9, quiescentMa: 1, dropoutV: .3, outputResistanceOhms: .05,
                evidence: { basis: "configured", conditions: "Synthetic steady-state step-down scenario for user configuration. Voltage/current/efficiency/dropout values are assumptions, not manufacturer ratings.", notes: "No switching control loop, physical trimmer, component selection, ripple or protection behavior is implied." } } },
    }, {
        templateId: "converter-boost-configured", category: "power", label: "Boost / step-up converter (configured)",
        searchTerms: ["stepup", "step up", "dc-dc", "dcdc", "switching converter"],
        shortDesc: "Editable DC scenario · 2.5–4.5V to5V · configured loss/current assumptions",
        spec: { kind: "module", name: "Configured boost / step-up converter", subtitle: "Synthetic5V DC scenario · configure for your hardware", voltage: "5V",
            pins: { left: [{ id: "VIN", role: "power_vin", label: "VIN" }, { id: "GND", role: "gnd", label: "GND" }], right: [{ id: "VOUT", role: "other", label: "VOUT" }] },
            powerProfile: { version: 1, kind: "converter", topology: "switching", input: { pinId: "VIN", returnPinId: "GND", minVoltageV: 2.5, maxVoltageV: 4.5 },
                output: { pinId: "VOUT", returnPinId: "GND", voltageV: 5, maxCurrentMa: 1000 }, efficiency: .85, quiescentMa: 1, dropoutV: 0, outputResistanceOhms: .05,
                evidence: { basis: "configured", conditions: "Synthetic steady-state step-up scenario. All parameters require user verification for the selected converter and source; input current can exceed output current.", notes: "No diode/pass-through, enable transfer, switching loop or real protective-device behavior is implied." } } },
    }],
};
