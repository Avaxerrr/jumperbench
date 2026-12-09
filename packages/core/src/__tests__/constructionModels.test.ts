import { describe, expect, it } from "vitest";
import { boardToLibrarySpec, computeDiagram, DEFAULT_SIMULATION_INPUT, getAllComponentTemplates, getPartCapabilities, isPartGpioPin, measureMultimeter, normalizeWiringSpec, registerBoardDatabaseEntry, renderDiagramSvg, simulateDiagram, traceElectricalNet } from "../index.js";
import { buildFirmwareGraph, buildPowerGraph } from "../parts/connectivity.js";
import { board as uno } from "../parts/boards/arduino--uno-r3.js";
const preset = (id:string) => { const item=getAllComponentTemplates().find(t=>t.templateId===id); if(!item)throw Error(id);return item.spec; };
const off={...DEFAULT_SIMULATION_INPUT,powered:false};

describe("static contact topology",()=>{
  it.each([false,true])("routes SPDT current and continuity through exactly the selected throw (%s)",pressed=>{
    const d=normalizeWiringSpec({title:"Changeover",boards:[
      {id:"s",kind:"battery",voltage:"5V"},{id:"sw",...preset("switch-spdt")},
      {id:"nc",kind:"resistor",value:"1kΩ"},{id:"no",kind:"resistor",value:"1kΩ"},
    ],wires:[{from:"s.POS",to:"sw.COM"},{from:"sw.NC",to:"nc.A"},{from:"sw.NO",to:"no.A"},{from:"nc.B",to:"s.NEG"},{from:"no.B",to:"s.NEG"}]});
    const input={...DEFAULT_SIMULATION_INPUT,switchClosed:{sw:pressed}},sim=simulateDiagram(d,input),selected=pressed?"no":"nc",other=pressed?"nc":"no";
    expect(sim.pinVoltages[`${selected}.A`]).toBeGreaterThan(4.8);
    expect(Math.abs(sim.pinVoltages[`${other}.A`]??0)).toBeLessThan(.01);
    const meterInput={...input,powered:false},meter=simulateDiagram(d,meterInput);
    expect(measureMultimeter(d,meter,meterInput,"sw.COM",pressed?"sw.NO":"sw.NC").continuity).toBe(true);
    expect(measureMultimeter(d,meter,meterInput,"sw.COM",pressed?"sw.NC":"sw.NO").continuity).toBe(false);
    expect(buildPowerGraph(d,input).walk(["sw.COM"]).refs.has(pressed?"sw.NO":"sw.NC")).toBe(true);
  });
  it("opens a normally closed two-terminal contact when actuated",()=>{
    const d=normalizeWiringSpec({title:"NC",boards:[{id:"s",kind:"button",props:{switchAction:"momentary-nc"}}]});
    for(const pressed of [false,true]){const i={...off,switchClosed:{s:pressed}};expect(measureMultimeter(d,simulateDiagram(d,i),i,"s.A","s.B").continuity).toBe(!pressed);}
  });
});

describe.each([["breadboard-400",400,30],["breadboard-830-split",830,63]] as const)("%s",(id,count,lastRow)=>{
  it("models only five-hole strips and explicitly separate rail segments",()=>{
    const d=normalizeWiringSpec({title:"Breadboard",boards:[{id:"b",...preset(id)}]}),sim=simulateDiagram(d,off);
    expect(d.boards[0]!.pins).toHaveLength(count);
    const connected=(a:string,b:string)=>measureMultimeter(d,sim,off,`b.${a}`,`b.${b}`).continuity;
    expect(connected("A1","E1")).toBe(true);expect(connected("F1","J1")).toBe(true);
    expect(connected("A1","F1")).toBe(false);expect(connected("A1","A2")).toBe(false);
    expect(connected("LP1","LP25")).toBe(true);expect(connected("LP1","LN1")).toBe(false);
    expect(connected("LP1","RP1")).toBe(false);expect(connected("LP1","A1")).toBe(false);
    if(count===830){expect(connected("LP25","LP26")).toBe(false);expect(connected("LP26","LP50")).toBe(true);}
    expect(connected(`A${lastRow}`,`E${lastRow}`)).toBe(true);
    expect(traceElectricalNet(d,"b.A1").pinRefs.size).toBe(5);
    expect(getPartCapabilities(d.boards[0]!).controls.gpio).not.toBe(true);
  });
  it("uses distinct interior sockets in both themes and custom sizes and preserves identities",()=>{
    for(const width of [400,640]) {
      const spec={title:"Socket grid",boards:[{id:"b",...preset(id),sizeMode:"custom" as const,width,height:900}]};
      const c=computeDiagram(normalizeWiringSpec(spec)),b=c.boards[0]!;
      expect(b.pins).toHaveLength(count);expect(new Set(b.pins.map(p=>`${p.x}/${p.y}`)).size).toBe(count);
      expect(b.hidePinLabels).toBe(true);
      for(const p of b.pins){expect(p.x).toBeGreaterThan(b.rect.x);expect(p.x).toBeLessThan(b.rect.x+b.rect.width);expect(p.y).toBeGreaterThan(b.rect.y);expect(p.y).toBeLessThan(b.rect.y+b.rect.height);}
      for(const theme of ["dark","light"] as const)expect(renderDiagramSvg(c,{theme})).not.toMatch(/NaN|undefined/);
      const saved=JSON.parse(JSON.stringify({title:"Saved",boards:[{id:"b",...boardToLibrarySpec(c.diagram.boards[0]!)}]}));
      expect(normalizeWiringSpec(saved).boards[0]!.pins).toEqual(c.diagram.boards[0]!.pins);
    }
  });
  it("carries a real DC load across one strip without energizing the next row",()=>{
    const d=normalizeWiringSpec({title:"Breadboard DC",boards:[{id:"b",...preset(id)},{id:"s",kind:"battery",voltage:"5V"},{id:"r",kind:"resistor",value:"1kΩ"}],
      wires:[{from:"s.POS",to:"b.A1"},{from:"b.E1",to:"r.A"},{from:"r.B",to:"s.NEG"}]});
    const sim=simulateDiagram(d,DEFAULT_SIMULATION_INPUT);
    expect(sim.pinVoltages["r.A"]).toBeGreaterThan(4.8);expect(sim.pinVoltages["b.A2"]).toBeNull();
    expect(sim.totalCurrentMa).toBeGreaterThan(4.8);expect(sim.totalCurrentMa).toBeLessThan(5.1);
  });
});

it("carries physical duplicate-pad bonds through every graph while preventing a second output driver",()=>{
  registerBoardDatabaseEntry({...uno,id:"construction/bonded-uno",spec:{...uno.spec,pins:{...uno.spec.pins,right:[...(uno.spec.pins?.right??[]),{id:"D13_DUP",label:"D13 copy",role:"gpio",voltage:"5V"}]}},
    definition:{bonds:()=>[["D13","D13_DUP"]],power:{usb:true}},profile:{...uno.profile,pins:[...uno.profile.pins,{keys:["D13_DUP"],tags:[],gpioOutput:false,maxVoltage:"5V"}]}});
  const d=normalizeWiringSpec({title:"Physical bonds",boards:[{id:"m",template:"construction/bonded-uno"},{id:"r",kind:"resistor",value:"1kΩ"}],wires:[{from:"m.D13_DUP",to:"r.A"},{from:"r.B",to:"m.GND"}]});
  const i={...DEFAULT_SIMULATION_INPUT,mcuUsbPower:{m:true},gpioDrive:{"m.D13":"high" as const,"m.D13_DUP":"low" as const}},sim=simulateDiagram(d,i);
  expect(isPartGpioPin(d.boards[0]!,d.pinMap.get("m.D13_DUP")!)).toBe(false);
  expect(sim.pinVoltages["r.A"]).toBeGreaterThan(4.5);
  expect(traceElectricalNet(d,"m.D13",{throughPassives:false}).pinRefs.has("m.D13_DUP")).toBe(true);
  expect(buildPowerGraph(d,i).walk(["m.D13"]).refs.has("m.D13_DUP")).toBe(true);
  expect(buildFirmwareGraph(d).walk(["m.D13"]).refs.has("m.D13_DUP")).toBe(true);
  expect(measureMultimeter(d,simulateDiagram(d,off),off,"m.D13","m.D13_DUP").continuity).toBe(true);
});
