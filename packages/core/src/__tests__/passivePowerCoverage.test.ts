import { describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram } from "../index.js";
import { getPartPowerSupport } from "../powerSupport.js";
import { isPartController, isPartGpioPin } from "../parts/registry.js";

const ids=["vishay/ntcle100e3103jb0","adafruit/cds-photocell-161","vishay/1n5819-do41","keyestudio/ks0140-28byj48-5v"];
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source={id:"s",kind:"psu",voltage:"5V",props:{outputVoltageV:5,internalResistanceOhms:.001,maxCurrentA:2},pins:{right:[{id:"VCC",role:"power_vcc",voltage:"5V"},{id:"GND",role:"gnd"}]}};

describe("existing passive model coverage",()=>{
  it.each(ids)("labels the implemented DC scope on %s without claiming firmware or hardware measurement",template=>{
    const board=normalizeWiringSpec({title:"DC model scope",boards:[{id:"part",template}]}).boards[0]!;
    const support=getPartPowerSupport(board);
    expect(support.status).toBe("modeled");expect(support.complete).toBe(true);
    expect(support.detail).toMatch(/DC|resistance|windings/);
    expect(support.basis).toBe("configured");
    expect(isPartController(board)).toBe(false);
    expect(board.pins.every(pin=>!isPartGpioPin(board,pin))).toBe(true);
  });

  it.each([1000,5000,10000,1000000])("uses configured photocell resistance %sΩ without inventing lux",resistanceOhms=>{
    const d=normalizeWiringSpec({title:"Configured illumination resistance, not lux",boards:[source,{id:"p",template:"adafruit/cds-photocell-161",props:{resistanceOhms}}],
      wires:[{id:"feed",from:"s.VCC",to:"p.A"},{from:"p.B",to:"s.GND"}]});
    const s=simulateDiagram(d,input),volts=s.pinVoltages["p.A"]!-s.pinVoltages["p.B"]!;
    expect(s.converged).toBe(true);expect(s.powerValidity!.valid).toBe(true);
    expect(Math.abs(s.wireStates.feed!.currentMa-volts/resistanceOhms*1000)).toBeLessThan(.011);
    const restored=normalizeWiringSpec({title:"Saved resistance",boards:[{id:"p",...boardToLibrarySpec(d.boardMap.get("p")!)}]});
    expect(restored.boards[0]!.props!.resistanceOhms).toBe(resistanceOhms);
    expect(JSON.stringify(s.boardStates.p)).not.toMatch(/lux|brightness|light level/i);
  });

  it("retains the manufacturer's NTC reference condition rather than introducing a fake temperature input",()=>{
    const d=normalizeWiringSpec({title:"10k at25C",boards:[source,{id:"n",template:"vishay/ntcle100e3103jb0"}],wires:[{id:"feed",from:"s.VCC",to:"n.A"},{from:"n.B",to:"s.GND"}]});
    const s=simulateDiagram(d,input),volts=s.pinVoltages["n.A"]!-s.pinVoltages["n.B"]!;
    expect(Math.abs(s.wireStates.feed!.currentMa-volts/10000*1000)).toBeLessThan(.01);
    expect(s.powerValidity!.valid).toBe(true);
    expect(getPartPowerSupport(d.boardMap.get("n")!).detail).toContain("25°C");
  });

  it.each([false,true])("uses the existing Schottky constant-drop model and blocks the reverse DC path (reverse=%s)",reverse=>{
    const d=normalizeWiringSpec({title:"Low-current Schottky DC reference",boards:[source,{id:"d",template:"vishay/1n5819-do41"},{id:"r",kind:"resistor",props:{resistanceOhms:100}}],
      wires:[{id:"feed",from:"s.VCC",to:reverse?"d.K":"d.A"},{from:reverse?"d.A":"d.K",to:"r.A"},{from:"r.B",to:"s.GND"}]});
    const s=simulateDiagram(d,input),ma=s.wireStates.feed!.currentMa;
    expect(s.converged).toBe(true);
    if(reverse)expect(Math.abs(ma)).toBeLessThan(.001);
    else{
      expect(ma).toBeGreaterThan(40);
      const drop=s.pinVoltages["d.A"]!-s.pinVoltages["d.K"]!;
      expect(Math.abs(drop-(.6+ma/1000*5))).toBeLessThan(.003);
    }
    expect(getPartPowerSupport(d.boardMap.get("d")!).detail).toContain("not a fitted Schottky");
  });

  it.each([1,2,4])("sums actual winding power for %s energized50Ω stepper phases",count=>{
    const phases=["A","B","C","D"].slice(0,count);
    const d=normalizeWiringSpec({title:"Static windings, no motor motion",boards:[source,{id:"m",template:"keyestudio/ks0140-28byj48-5v"}],wires:[
      {id:"feed",from:"s.VCC",to:"m.COM"},...phases.map(id=>({id,from:`m.${id}`,to:"s.GND"}))]});
    const s=simulateDiagram(d,input);
    const expectedMa=phases.reduce((sum,id)=>sum+(s.pinVoltages["m.COM"]!-s.pinVoltages[`m.${id}`]!)/50*1000,0);
    expect(s.converged).toBe(true);expect(s.powerValidity!.valid).toBe(true);
    expect(Math.abs(s.wireStates.feed!.currentMa-expectedMa)).toBeLessThan(.05);
    expect(s.wireStates.feed!.currentMa).toBeGreaterThan(count*95);
    expect(getPartPowerSupport(d.boardMap.get("m")!).detail).toContain("No rotation");
  });
});
