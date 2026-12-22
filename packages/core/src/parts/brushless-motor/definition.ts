import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
import { renderMotor } from "./artwork.js";
import { motorScope, presets, series } from "./presets.js";

function dimension(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 500 ? value : fallback;
}

export const definition: ComponentDefinition = {
  kind: "brushless-motor", label: "Brushless motor", category: "actuator", icon: PART_ICONS.motor,
  frameless: true, terminals: { fixed: true }, templates: presets,
  defaultPins: { left: ["U", "V", "W"].map((id, i) => ({
    id, label: id, role: "other" as const, aliases: [["A", "B", "C"][i]!],
    note: "Logical phase lead. Check the motor and ESC documentation for actual colors and connector order.",
  })) },
  renderGlyph: renderMotor,
  measure: board => ({ width: Math.max(150, Math.min(270, (board.name.length + (board.value?.length ?? 0)) * 7 + 22)), height: 104 }),
  mechanical(board) {
    const diameter = dimension(board.props?.diameterMm, 28);
    const height = dimension(board.props?.heightMm, 33);
    const preset = presets.find(item => item.templateId === board.catalogId);
    const source = preset?.datasheetUrl;
    const reference = source && series.find(item => item.source === source);
    const original = reference && !reference.estimatedDiameter && board.props?.diameterMm === reference.diameterMm &&
      board.props.heightMm === reference.heightMm && board.props.size === reference.size &&
      board.props.kv === preset?.spec.props?.kv && board.props.shaftMm === reference.shaftMm &&
      board.props.mounting === reference.mount;
    return {
      model: "brushless", width: diameter, depth: diameter, height,
      accuracy: original ? "manufacturer" : "estimated",
      ...(source ? { source } : {}),
      anchors: [{ id: "shaft", x: 0, y: 0, z: height, angle: 0, accuracy: "estimated" }],
    };
  },
  power: {
    support: { scope: "reference", detail: motorScope },
    profile: { version: 1, kind: "reference", reason: motorScope },
  },
  guide: {
    kind: "brushless-motor", title: "Three-phase brushless motor", designator: "M", category: "electromechanical",
    summary: motorScope,
    howItWorks: "An electronic speed controller drives the three phase leads. KV describes approximate unloaded revolutions per minute per volt. Stator codes such as 2207 describe the internal stator size.",
    pinGuide: [{ pin: "U / V / W", cue: "Match the three phase outputs of a single ESC channel. Lead colors and plug orientation vary." }],
    tips: [
      "Do not connect a phase lead directly to a battery. Use the selected motor and ESC documentation.",
      "Peak ratings are reference data only. Verify propeller, voltage and cooling for your specific setup.",
      "Check measured dimensions before printing. The illustration omits mounting hardware, wires and propellers.",
    ],
    properties: [
      { key: "size", label: "Stator size", type: "text", defaultValue: "2207", hint: "Set outer dimensions separately below." },
      { key: "kv", label: "Motor KV", unit: "rpm/V", type: "number", min: 1, max: 200000, step: 1, defaultValue: 1900 },
      { key: "supply", label: "Supply reference", type: "text", defaultValue: "", placeholder: "From the motor data sheet" },
      { key: "peakA", label: "Peak current", type: "number", unit: "A", defaultValue: 0, min: 0, max: 1000, step: 0.01, hint: "0 means unknown. This rating applies only to the specified peak conditions." },
      { key: "diameterMm", label: "Outer diameter", type: "number", unit: "mm", min: 0.1, max: 500, step: 0.01, defaultValue: 28 },
      { key: "heightMm", label: "Overall height", type: "number", unit: "mm", min: 0.1, max: 500, step: 0.01, defaultValue: 33 },
      { key: "shaftMm", label: "Prop shaft diameter", type: "number", unit: "mm", min: 0.1, max: 100, step: 0.1, defaultValue: 5 },
      { key: "mounting", label: "Mounting pattern", type: "text", defaultValue: "", hint: "Reference only. Bolt holes and shaft details require a verified part model." },
    ],
  },
  formatValue: props => (props.size === props.catalogSize ? "" : props.size + " · ") + props.kv + "KV",
};
