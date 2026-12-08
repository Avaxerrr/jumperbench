import type { ComponentDefinition } from "../types.js";
import type { PartPackage } from "../register.js";
import { simulation } from "./simulation.example.js";
export const component: ComponentDefinition = {
    kind: "example-load", label: "Example resistive load", category: "passive", frameless: true,
    defaultPins: { left: ["A"], right: ["B"] }, terminals: { fixed: true }, trace: "pair", simulation,
    templates: [{ templateId: "example-load-1k", category: "passive", label: "Example load (1kΩ)",
            shortDesc: "Example of a new family with artwork, editable properties and a DC model",
            spec: { name: "Example load", kind: "example-load", props: { resistanceOhms: 1000 } } }],
    guide: { kind: "example-load", title: "Example load", designator: "R", category: "passive",
        summary: "A teaching example of a resistive load.", howItWorks: "Current follows I = V / R.",
        pinGuide: [{ pin: "A / B", cue: "Either orientation" }], tips: [],
        properties: [{ key: "resistanceOhms", label: "Resistance", unit: "Ω", type: "number", min: 1,
                max: 1000000, defaultValue: 1000, presets: [{ label: "1kΩ", value: 1000 }] }] },
    formatValue: props => `${props.resistanceOhms}Ω`,
    renderGlyph(pb, theme) {
        const [a, b] = pb.pins;
        if (!a || !b)
            return "";
        const x = pb.rect.x + pb.rect.width / 2, y = pb.rect.y + pb.rect.height / 2;
        const stroke = theme === "light" ? "#334155" : "#CBD5E1";
        return `<path data-example-load="true" d="M ${a.x} ${a.y} L ${x - 20} ${y} M ${x + 20} ${y} L ${b.x} ${b.y}" fill="none" stroke="${stroke}" stroke-width="3" />` +
            `<rect x="${x - 20}" y="${y - 10}" width="40" height="20" rx="3" fill="#B45309" stroke="${stroke}" />`;
    },
};
export const componentExample: PartPackage = { components: [component] };
