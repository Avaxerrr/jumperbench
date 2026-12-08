import type { PartPackage } from "../register.js";
import type { ComponentDefinition } from "../types.js";
import { resolveComponentProps } from "../properties.js";
import { moduleExample } from "./module.example.js";

/** Fictional parts exercising the same contracts as a real extension package. */
const controller: ComponentDefinition = {
  kind: "example-workflow-controller", label: "Example workflow controller", category: "mcu", controller: true,
  defaultPins: { left: [{ id: "VCC", role: "power_5v" }, { id: "GND", role: "gnd" }],
    right: [{ id: "CS", role: "gpio" }, { id: "SDA", role: "i2c_sda" }, { id: "SCL", role: "i2c_scl" }] },
  pinPitch: 48, measure: () => ({ width: 300, height: 220 }), power: { draw: () => ({ typicalMa: 10, peakMa: 10 }) },
  simulation: { connections: () => [["VCC", "GND"]], stamp: ({ resistor }) => resistor("VCC", "GND", 500),
    readout: ({ board, voltage }) => { const volts = (voltage("VCC") ?? 0) - (voltage("GND") ?? 0); return { boardId: board.id,
      status: volts > 4 ? "powered" : "idle", active: volts > 4, voltageV: volts, detail: volts > 4 ? "POWERED" : "UNPOWERED" }; } },
};
const peripheral: ComponentDefinition = {
  kind: "example-workflow-peripheral", label: "Example workflow peripheral", category: "sensor",
  defaultPins: { left: [{ id: "VCC", role: "power_5v" }, { id: "GND", role: "gnd" }], right: [{ id: "CS", role: "spi_cs" }, { id: "SDA", role: "i2c_sda" }] },
  guide: { kind: "example-workflow-peripheral", title: "Example workflow peripheral", designator: "U", category: "active",
    summary: "Fictional configurable load and bus endpoint.", howItWorks: "A steady-state load; it does not emulate firmware.", pinGuide: [], tips: [],
    properties: [{ key: "drawMa", label: "Rated current", unit: "mA", type: "number", defaultValue: 20, min: 1, max: 1000 }] },
  formatValue: props => `${props.drawMa}mA`,
  power: { draw: board => { const ma = Number(resolveComponentProps(board).drawMa); return { typicalMa: ma, peakMa: ma }; } },
  simulation: { connections: () => [["VCC", "GND"]], stamp: ({ resistor, numberProp }) => resistor("VCC", "GND", 5000 / Math.max(1, numberProp("drawMa", 20))),
    readout: ({ board, voltage, numberProp }) => { const volts = (voltage("VCC") ?? 0) - (voltage("GND") ?? 0); return { boardId: board.id,
      status: volts > 0.1 ? "powered" : "idle", active: volts > 0.1, currentMa: volts * Math.max(1, numberProp("drawMa", 20)) / 5 }; } },
  templates: [{ templateId: "example-workflow-peripheral", category: "sensor", label: "Example workflow peripheral", shortDesc: "Teaching data only", spec: { kind: "example-workflow-peripheral" } }],
};
const isolation: ComponentDefinition = {
  kind: "example-workflow-isolation", label: "Example isolated domains", category: "module",
  defaultPins: { left: [{ id: "GND_IN", role: "gnd" }, { id: "SIG_IN", role: "gpio" }], right: [{ id: "GND_OUT", role: "gnd" }, { id: "SIG_OUT", role: "gpio" }] },
  power: { returnPin: (_board, pinId) => pinId.endsWith("IN") ? "GND_IN" : "GND_OUT" },
  simulation: { connections: () => [["SIG_IN", "GND_IN"], ["SIG_OUT", "GND_OUT"]], stamp: () => {}, continuity: () => [] },
  templates: [{ templateId: "example-workflow-isolation", category: "module", label: "Example isolated domains", shortDesc: "Wiring example; no signal transfer model", spec: { kind: "example-workflow-isolation" } }],
};
const base = moduleExample.boards![0]!;
export const workflowExample: PartPackage = {
  components: [controller, peripheral, isolation],
  boards: [{ ...base, id: "example/workflow-controller", model: "Workflow controller", spec: { kind: controller.kind, name: "Example workflow controller" },
    profile: { ...base.profile, id: "example/workflow-controller", name: "Example workflow controller" },
    electrical: { typicalMa: 10, peakMa: 10, hasUsbPower: false },
    firmware: { family: "generic", pins: { CS: { arduino: "42", micropython: "42", circuitpython: "board.IO42" },
      SDA: { arduino: "21", micropython: "21", circuitpython: "board.IO21" }, SCL: { arduino: "22", micropython: "22", circuitpython: "board.IO22" } } } }],
};
