import { definition as button } from "./definition.js";
import type { ComponentDefinition } from "../types.js";

export const tactile: ComponentDefinition = {
  ...button, kind: "tactile-4pin", label: "Four-leg tactile button",
  modelSource: "button/fourLeg.ts",
  pinPitch: 20, measure: () => ({ width: 106, height: 84 }),
  defaultPins: {
    left: [{ id: "A1", role: "other" }, { id: "A2", role: "other" }],
    right: [{ id: "B1", role: "other" }, { id: "B2", role: "other" }],
  },
  templates: [{ templateId: "button-tactile-4pin", category: "passive", label: "Tactile push button (4 pins)",
    shortDesc: "6 mm · two permanently paired sides", searchTerms: ["4 legs four leg 4-pin momentary switch"],
    spec: { kind: "tactile-4pin", name: "Push button", props: { switchAction: "momentary-no" } } }],
  bonds: board => ([["A1", "A2"], ["B1", "B2"]] as const).filter(pair => pair.every(id => board.pins.some(p => p.id === id))),
  trace: undefined,
  guide: { ...button.guide!, kind: "tactile-4pin", title: "Four-leg tactile button",
    summary: "The two A leads are paired. The two B leads form a second pair. Pressing a normally open button bridges A to B.",
    pinGuide: [{ pin: "A1 / A2", cue: "Same contact, even when released." }, { pin: "B1 / B2", cue: "Second contact. Verify pairs by continuity before wiring." }] },
};
