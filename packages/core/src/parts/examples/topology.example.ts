import type { PartPackage } from "../register.js";
import type { ComponentDefinition } from "../types.js";

/** Fictional multi-output supply: replace teaching values with verified ratings. */
export const topologySupply: ComponentDefinition = {
  kind: "example-topology-source", label: "Example multi-output supply", category: "power",
  defaultPins: { left: [{ id: "GND", role: "gnd" }], right: [
    { id: "USB", role: "usb_power", voltage: "5V" }, { id: "BARREL", role: "barrel_power", voltage: "9V" },
    { id: "A", role: "power_vcc" }, { id: "B", role: "power_vcc" },
  ] },
  power: { sources: board => [
    { pinId: "USB", voltageV: 5, maxCurrentMa: 1000, enabled: board.props?.enabled !== false },
    { pinId: "BARREL", voltageV: 9, maxCurrentMa: 1000, enabled: board.props?.enabled !== false },
    { pinId: "A", voltageV: 5, maxCurrentMa: 100, label: "5V", enabled: board.props?.enabled !== false },
    { pinId: "B", voltageV: 5, maxCurrentMa: 1000, label: "5V", enabled: board.props?.enabled !== false },
  ] },
  simulation: {
    connections: () => [["USB", "GND"], ["BARREL", "GND"], ["A", "GND"], ["B", "GND"]],
    stamp: ({ source, board }) => { if (board.props?.enabled !== false) {
      source("USB", "GND", 5); source("BARREL", "GND", 9); source("A", "GND", 5); source("B", "GND", 5);
    } },
  },
  templates: [{ templateId: "example-topology-source", category: "power", label: "Example multi-output supply", shortDesc: "Independent outputs",
    spec: { kind: "example-topology-source" } }],
};

/** Two independent passive channels. Power paths, firmware paths and trace are separate policies. */
export const topologyBridge: ComponentDefinition = {
  kind: "example-topology-bridge", label: "Example dual bridge", category: "connector",
  defaultPins: { left: [{ id: "A_IN", role: "other" }, { id: "B_IN", role: "other" }],
    right: [{ id: "A_OUT", role: "other" }, { id: "B_OUT", role: "other" }] },
  power: { connections: (board, input) => input.switchClosed[board.id] === false ? [] : [["A_IN", "A_OUT"], ["B_IN", "B_OUT"]] },
  firmwarePassThrough: () => [["A_IN", "A_OUT"], ["B_IN", "B_OUT"]],
  trace: () => [["A_IN", "A_OUT"], ["B_IN", "B_OUT"]],
  simulation: {
    continuity: (board, input) => input.switchClosed[board.id] === false ? [] : [["A_IN", "A_OUT"], ["B_IN", "B_OUT"]],
    connections: () => [["A_IN", "A_OUT"], ["B_IN", "B_OUT"]],
    stamp: ({ board, input, resistor }) => { if (input.switchClosed[board.id] !== false) {
      resistor("A_IN", "A_OUT", 0.1); resistor("B_IN", "B_OUT", 0.1);
    } },
  },
  templates: [{ templateId: "example-topology-bridge", category: "connector", label: "Example dual bridge", shortDesc: "Two independent channels",
    spec: { kind: "example-topology-bridge" } }],
};
export const topologyExample: PartPackage = { components: [topologySupply, topologyBridge] };
