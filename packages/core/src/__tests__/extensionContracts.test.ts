import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  canSwapComponentPolarity, computePowerBudget, DEFAULT_SIMULATION_INPUT, getAllComponentTemplates,
  getPartCapabilities, isMcuUsbPowered, normalizeWiringSpec, registerComponent, registerPartPackage, registerBoardDatabaseEntry,
  resolveComponentProps, simulateDiagram, swapComponentPolarityInSpec, traceElectricalNet, updateBoardInSpec, validatePartCatalog,
} from "../index.js";
import { moduleExample } from "../parts/examples/module.example.js";
import { sourceExample } from "../parts/examples/source.example.js";
import type { ComponentDefinition } from "../parts/types.js";
import type { WiringSpecInput } from "../schema.js";

const base = moduleExample.boards![0]!;
const hydrate = (spec: WiringSpecInput["boards"][number]) => normalizeWiringSpec({title:"Extension contract",boards:[spec],wires:[]}).boards[0]!;

describe("component extension contracts", () => {
  it("hydrates the same settings through a one-line template and the full catalog entry", () => {
    registerPartPackage({boards:[{...base,id:"contract/defaults",spec:{...base.spec,value:"Preset",color:"#123456",polarized:true,
      sizeMode:"custom",width:240,height:180,position:"left",props:{gain:7,offset:2}},
      definition:{formatValue: props => `${props.gain}/${props.offset}`}}]});
    const item = getAllComponentTemplates().find(item => item.templateId === "contract/defaults")!;
    const minimal = hydrate({id:"part",template:"contract/defaults"});
    expect(minimal).toEqual(hydrate({...item.spec,id:"part"}));
    expect(minimal).toMatchObject({value:"Preset",color:"#123456",polarized:true,customWidth:240,customHeight:180,position:"left",props:{gain:7,offset:2}});
    const override = hydrate({id:"part",template:"contract/defaults",value:"Override",polarized:false,props:{gain:9}});
    expect(override).toMatchObject({value:"Override",polarized:false,props:{gain:9,offset:2}});
    const changed = updateBoardInSpec({title:"Partial edit",boards:[{id:"part",template:"contract/defaults"}],wires:[]},"part",{props:{gain:9}});
    expect(hydrate(changed.boards[0]!).value).toBe("9/2");
    expect(resolveComponentProps(hydrate(changed.boards[0]!))).toMatchObject({gain:9,offset:2});
  });

  it("counts a custom primary source in current totals and the power budget", () => {
    registerPartPackage(sourceExample);
    const diagram = normalizeWiringSpec({title:"Custom source",boards:[{id:"s",kind:"example-source"},{id:"r",kind:"resistor",value:"1kΩ"}],
      wires:[{id:"feed",from:"s.POS",to:"r.A"},{from:"r.B",to:"s.NEG"}]});
    const simulation = simulateDiagram(diagram);
    expect(simulation.totalCurrentMa).toBeCloseTo(simulation.wireStates.feed!.currentMa,1);
    expect(simulation.totalCurrentMa).toBeCloseTo(5,1);
    expect(simulation.boardStates.s).toMatchObject({status:"powered",active:true});
    expect(computePowerBudget(diagram).activeSources).toContainEqual(expect.objectContaining({boardId:"s",kind:"custom",maxMa:500}));
    expect(validatePartCatalog()).toEqual([]);
  });

  it("accounts for a negative primary rail without changing its polarity", () => {
    registerComponent({kind:"contract-negative",label:"Negative source",defaultPins:{left:[{id:"GND",role:"gnd"}],right:[{id:"OUT",role:"power_vcc"}]},
      power:{sources:()=>[{pinId:"OUT",voltageV:-5,maxCurrentMa:500}]},
      simulation:{connections:()=>[["OUT","GND"]],stamp:({source})=>source("OUT","GND",-5)}});
    const diagram=normalizeWiringSpec({title:"Negative source",boards:[{id:"s",kind:"contract-negative"},{id:"r",kind:"resistor",value:"1kΩ"}],
      wires:[{from:"s.OUT",to:"r.A"},{from:"r.B",to:"s.GND"}]});
    expect(diagram.pinMap.get("s.OUT")?.voltage?.min).toBe(-5);
    const simulation=simulateDiagram(diagram);
    expect(simulation.pinVoltages["s.OUT"]).toBeLessThan(0);
    expect(simulation.totalCurrentMa).toBeCloseTo(5,1);
  });

  it("uses source and load metadata for rail overload checks", () => {
    registerComponent({kind:"contract-heavy-load",label:"Rated load",defaultPins:{left:[{id:"VCC",role:"power_vcc"},{id:"GND",role:"gnd"}]},
      power:{draw:()=>({typicalMa:600,peakMa:700})}});
    const diagram=normalizeWiringSpec({title:"Rated rail",boards:[{id:"s",kind:"example-source"},{id:"load",kind:"contract-heavy-load"}],
      wires:[{from:"s.POS",to:"load.VCC"},{from:"s.NEG",to:"load.GND"}]});
    expect(diagram.pinMap.get("s.POS")?.voltage?.min).toBe(5);
    const budget=computePowerBudget(diagram);
    expect(budget.totalTypicalMa).toBe(600);
    expect(budget.rails).toContainEqual(expect.objectContaining({sourceBoardId:"s",limitMa:500,overloadedTypical:true,overloadedPeak:true}));
  });

  it("detects a short powered by a custom source", () => {
    const diagram = normalizeWiringSpec({title:"Short",boards:[{id:"s",kind:"example-source"}],wires:[{id:"short",from:"s.POS",to:"s.NEG"}]});
    const simulation = simulateDiagram(diagram);
    expect(simulation.totalCurrentMa).toBeGreaterThan(2000);
    expect(simulation.shortCircuit).toBe(true);
    expect(simulation.alerts.some(alert => alert.boardId === "s" && alert.severity === "error")).toBe(true);
  });

  it("can mark dependent outputs so upstream power is not counted again", () => {
    registerComponent({kind:"contract-dependent",label:"Dependent output",defaultPins:{left:[{id:"N",role:"gnd"}],right:["P"]},
      simulation:{connections:()=>[["P","N"]],stamp:({source})=>source("P","N",5,0.5,{primary:false})}});
    const diagram = normalizeWiringSpec({title:"Dependent source",boards:[{id:"s",kind:"contract-dependent"},{id:"r",kind:"resistor",value:"1kΩ"}],
      wires:[{id:"feed",from:"s.P",to:"r.A"},{from:"r.B",to:"s.N"}]});
    const simulation = simulateDiagram(diagram);
    expect(simulation.wireStates.feed!.currentMa).toBeCloseTo(5,1);
    expect(simulation.totalCurrentMa).toBe(0);
  });

  it.each(["mcu","psu","battery","rail"])("executes an explicit model instead of shared %s behavior", kind => {
    const stamp = vi.fn(({source}) => source("OUT","GND",2));
    registerPartPackage({boards:[{...base,id:`contract/${kind}`,electrical:{typicalMa:1,peakMa:2,hasUsbPower:true},
      spec:{name:"Model override",kind,pins:{left:[{id:"GND",role:"gnd"},{id:"OUT",role:"power_5v"}]}},
      simulation:{connections:()=>[["OUT","GND"]],stamp}}]});
    const diagram = normalizeWiringSpec({title:"Model override",boards:[{id:"part",template:`contract/${kind}`}],wires:[]});
    const simulation = simulateDiagram(diagram);
    expect(stamp).toHaveBeenCalled();
    expect(computePowerBudget(diagram).activeSources).toEqual([]);
    expect(simulation.pinVoltages["part.OUT"]).toBeCloseTo(2,2);
    expect(getPartCapabilities(diagram.boards[0]!).simulation).toBe("model");
  });

  it("lets the USB control disconnect a wired simulated USB supply", () => {
    const diagram=normalizeWiringSpec(JSON.parse(readFileSync(new URL("../../../../examples/simple-uno-led-button.json",import.meta.url),"utf8")));
    const board=diagram.boards.find(board=>board.kind === "mcu")!;
    const input={...DEFAULT_SIMULATION_INPUT,mcuUsbPower:{[board.id]:false}};
    expect(isMcuUsbPowered(diagram,board,input)).toBe(false);
    expect(simulateDiagram(diagram,input).boardStates[board.id]?.active).toBe(false);
    expect(computePowerBudget(diagram,input).rails.some(rail=>rail.sourceBoardId === board.id)).toBe(false);
    expect(simulateDiagram(diagram,{...input,mcuUsbPower:{[board.id]:true}}).boardStates[board.id]?.active).toBe(true);
  });

  it("honors custom polarity IDs and keeps wire references stable", () => {
    registerComponent({kind:"contract-polarity",label:"Custom polarity",defaultPins:{left:["P"],right:["N"]},terminals:{canSwapPolarity:()=>true}});
    const spec: WiringSpecInput = {title:"Polarity",boards:[{id:"part",kind:"contract-polarity",polarized:true},{id:"r",kind:"resistor"}],wires:[{from:"part.P",to:"r.A"}]};
    expect(canSwapComponentPolarity(normalizeWiringSpec(spec).boards[0]!)).toBe(true);
    const swapped = swapComponentPolarityInSpec(spec,"part");
    expect(normalizeWiringSpec(swapped).boards[0]!.pins.map(pin=>pin.id)).toEqual(["N","P"]);
    expect(swapped.wires).toEqual(spec.wires);
    expect(normalizeWiringSpec(swapComponentPolarityInSpec(swapped,"part"))).toEqual(normalizeWiringSpec(spec));
  });

  it("traces arbitrary terminal pairs without joining separate channels", () => {
    registerComponent({kind:"contract-dual",label:"Two isolated channels",defaultPins:{left:["A_IN","B_IN"],right:["A_OUT","B_OUT"]},trace:()=>[["A_IN","A_OUT"],["B_IN","B_OUT"]]});
    const diagram=normalizeWiringSpec({title:"Trace",boards:[{id:"part",kind:"contract-dual"}],wires:[]});
    expect([...traceElectricalNet(diagram,"part.A_IN").pinRefs].sort()).toEqual(["part.A_IN","part.A_OUT"]);
    expect([...traceElectricalNet(diagram,"part.A_IN",{throughPassives:false}).pinRefs]).toEqual(["part.A_IN"]);
  });

  it("validates properties from board overrides and preserves other inherited controls", () => {
    const record={...base,id:"contract/invalid-guide",definition:{guide:{kind:"sensor",title:"Invalid",designator:"U",category:"active" as const,
      summary:"",howItWorks:"",tips:[],pinGuide:[],properties:[{key:"gain",label:"Gain",type:"number" as const,min:1,max:10,defaultValue:-100}]}}};
    registerBoardDatabaseEntry(record);
    expect(validatePartCatalog()).toContain("contract/invalid-guide.gain: invalid default or range");
    registerBoardDatabaseEntry({...record,definition:{guide:{...record.definition.guide,properties:[{...record.definition.guide.properties[0]!,defaultValue:2}]}}},{replace:true});
    registerBoardDatabaseEntry({...base,id:"contract/controls",spec:{...base.spec,kind:"mcu"},definition:{controls:{gpio:false}}});
    expect(getPartCapabilities(hydrate({id:"part",template:"contract/controls"})).controls).toMatchObject({gpio:false,usbPower:true});
    expect(validatePartCatalog()).toEqual([]);
  });

  it("validates a registered icon before it reaches the catalog UI", () => {
    registerComponent({kind:"contract-icon",label:"Invalid icon",icon:{viewBox:"0 0 0 24",paths:[]}});
    expect(validatePartCatalog()).toContain("contract-icon: invalid catalog icon");
    registerComponent({kind:"contract-icon",label:"Valid icon",icon:{paths:["M2 12h20"]}},{replace:true});
    expect(validatePartCatalog()).toEqual([]);
  });

  it("reports invalid trace, continuity and simulation pin references", () => {
    const definition: ComponentDefinition={kind:"contract-invalid",label:"Broken hook",defaultPins:{left:["A"],right:["B"]},
      templates:[{templateId:"contract-invalid-hook",category:"passive",label:"Broken",shortDesc:"",spec:{kind:"contract-invalid"}}],
      trace:()=>[["A","MISSING"]],simulation:{connections:()=>[["A","B"]],continuity:()=>[["A","MISSING"]],stamp:({resistor})=>resistor("A","MISSING",1000)}};
    registerComponent(definition);
    const errors=validatePartCatalog().filter(error=>error.startsWith("contract-invalid-hook:"));
    expect(errors.some(error=>error.includes("trace references missing terminal MISSING"))).toBe(true);
    expect(errors.some(error=>error.includes("continuity references missing terminal MISSING"))).toBe(true);
    expect(errors.some(error=>error.includes("Simulation for contract-invalid references missing pin MISSING"))).toBe(true);
    registerComponent({...definition,trace:undefined,simulation:undefined},{replace:true});
    expect(validatePartCatalog()).toEqual([]);
  });
});
