import { describe,expect,it } from "vitest";
import { DEFAULT_SIMULATION_INPUT,getPartCapabilities,normalizeWiringSpec,simulateDiagram,traceElectricalNet } from "../index.js";
describe("remaining construction and source references",()=>{
  it("powers a real DC load through the compact USB supply preset and bundled cable",()=>{
    const d=normalizeWiringSpec({title:"USB fixture",boards:[{id:"s",catalogId:"supply-usb-5v"},{id:"m",template:"raspberrypi/pico-2"},{id:"r",kind:"resistor",value:"1kΩ"}],
      wires:[{from:"s.USB",to:"m.USB"},{from:"m.3V3",to:"r.A"},{from:"r.B",to:"m.GND"}]});
    const sim=simulateDiagram(d,{...DEFAULT_SIMULATION_INPUT,requireExplicitPowerSource:true});
    expect(sim.boardStates.m?.active).toBe(true);expect(sim.pinVoltages["r.A"]).toBeGreaterThan(3.1);expect(Number.isFinite(sim.totalCurrentMa)).toBe(true);
    expect(d.boards[0]!.pins.map(p=>p.id)).toEqual(["USB"]);
  });
  it("keeps bipolar stepper windings independent and uses their declared DC resistance",()=>{
    const d=normalizeWiringSpec({title:"Two coils",boards:[{id:"s",kind:"battery",voltage:"5V"},{id:"m",catalogId:"stepper-bipolar-4",props:{coilOhms:50}}],
      wires:[{from:"s.POS",to:"m.A_PLUS"},{from:"s.NEG",to:"m.A_MINUS"}]});
    const sim=simulateDiagram(d,DEFAULT_SIMULATION_INPUT),drop=sim.pinVoltages["m.A_PLUS"]!-sim.pinVoltages["m.A_MINUS"]!;
    expect(sim.totalCurrentMa).toBeCloseTo(drop/50*1000,1);expect(sim.pinVoltages["m.B_PLUS"]).toBeNull();
    const trace=traceElectricalNet(d,"m.A_PLUS");expect(trace.pinRefs.has("m.A_MINUS")).toBe(true);expect(trace.pinRefs.has("m.B_PLUS")).toBe(false);
  });
  it("provides four unipolar half-windings to a common node without a mechanical readout",()=>{
    const d=normalizeWiringSpec({title:"Unipolar coil",boards:[{id:"s",kind:"battery",voltage:"5V"},{id:"m",catalogId:"stepper-unipolar-5",props:{coilOhms:50}}],
      wires:[{from:"s.POS",to:"m.COM"},{from:"s.NEG",to:"m.A"}]});
    const sim=simulateDiagram(d,DEFAULT_SIMULATION_INPUT);
    expect(sim.totalCurrentMa).toBeGreaterThan(90);expect(sim.totalCurrentMa).toBeLessThan(101);
    expect(JSON.stringify(sim.boardStates.m??{})).not.toMatch(/rpm|torque|steps|spin/i);
    expect(d.boards[1]!.pins).toHaveLength(5);
  });
  it.each(["vishay/bzx55c5v1-tap-do35","vishay/smbj5v0a-e3-52-smb"])("%s clamps only through its explicit current-limited avalanche equations",template=>{
    const d=normalizeWiringSpec({title:"Reference clamp only",boards:[{id:"s",kind:"battery",voltage:"12V"},{id:"r",kind:"resistor",value:"1kΩ"},{id:"p",template}],
      wires:[{from:"s.POS",to:"r.A"},{from:"r.B",to:"p.K"},{from:"p.A",to:"s.NEG"}]});
    const sim=simulateDiagram(d,DEFAULT_SIMULATION_INPUT);
    expect(getPartCapabilities(d.boards[2]!).simulation).toBe("model");
    expect(sim.pinVoltages["p.K"]).toBeGreaterThan(template.includes("bzx")?4.9:7);expect(sim.pinVoltages["p.K"]).toBeLessThan(template.includes("bzx")?5.4:7.2);expect(sim.totalCurrentMa).toBeGreaterThan(4);expect(sim.converged).toBe(true);
  });
});
