import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.motor,
    kind: "motor", label: "DC Motor", category: "actuator",
    simulation,
    frameless: false,
    defaultPins: { left: [{ id: "A", label: "M+", role: "other" }], right: [{ id: "B", label: "M-", role: "other" }] },
    terminals: { fixed: true },
    templates: [{ templateId: "motor-dc", category: "actuator", label: "Brushed DC motor", searchTerms: ["robotics"], shortDesc: "20Ω editable DC winding approximation; no speed/torque model", spec: { kind: "motor", name: "DC motor", props: { windingOhms: 20 } } }],
    guide: { kind: "motor", title: "Brushed DC motor · DC winding model", designator: "M", category: "electromechanical",
      summary: "Two-terminal resistive winding approximation for load wiring.", howItWorks: "Current is set by winding resistance. No back-EMF, rotation, torque, stall heating or mechanical dynamics are simulated.",
      pinGuide: [{ pin: "M+ / M-", cue: "Logical motor terminals. Reverse polarity with a suitable driver; add the driver's specified protection and supply decoupling." }],
      tips: ["Use measured winding resistance for the intended motor. Provide a driver and adequate separate motor power."],
      properties: [{ key: "windingOhms", label: "DC winding resistance", unit: "Ω", type: "number", min: .1, max: 10000, step: .1, defaultValue: 20 }],
    },
};
