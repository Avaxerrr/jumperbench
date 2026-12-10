import { describe, expect, it } from "vitest";
import { listBoardDatabaseEntries } from "../boardDatabase.js";
import { normalizeWiringSpec } from "../schema.js";
import { DEFAULT_SIMULATION_INPUT, simulateDiagram } from "../simulate.js";
import { getPartPowerSupport } from "../powerSupport.js";
import { validatePowerProfileForPins } from "../powerProfiles.js";
import { getAllComponentTemplates, isPartGpioPin } from "../parts/registry.js";

const records = listBoardDatabaseEntries().filter(board => board.id.startsWith("espressif/") || /^seeed\/xiao-esp32/.test(board.id));
const input = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true };
const fixture = (template: string) => {
  const d = normalizeWiringSpec({ title: "Authored board paths; synthetic external load", boards: [{ id: "board", template }] });
  const board = d.boards[0]!;
  if (board.powerProfile?.kind !== "system") throw new Error(`Missing system profile ${template}`);
  return { board, p: board.powerProfile };
};

describe("Espressif and XIAO ESP32 authored supply models", () => {
  it("covers the exact owned inventory without renaming terminals", () => {
    expect(records).toHaveLength(17);
    for (const record of records) {
      const { board, p } = fixture(record.id);
      expect(validatePowerProfileForPins(p, board.pins), record.id).toEqual([]);
      const ports=board.pins.filter(pin => pin.role === "usb_power");
      for(const port of ports)expect(p.inputPaths!.some(path=>path.fromPinId===port.id)||p.connections.some(path=>path.fromPinId===port.id)).toBe(true);
      expect(p.usbSource?.pinId).toBe(ports[0]!.id);
      expect(p.modes[0]!.loads.every(load => load.model.type === "unknown")).toBe(true);
      expect(getPartPowerSupport(board).complete).toBe(false);
      expect(p.evidence?.source).toMatch(/^https:\/\//);
      expect(p.evidence?.notes).toContain("not spare peripheral capacity");
    }
  });

  it.each(records.map(record => record.id))("supplies a real external 3V3 load through %s conversion", template => {
    const { p } = fixture(template);
    const stage = p.converters[0]!;
    const d = normalizeWiringSpec({ title: "Unknown own draw does not remove valid supply paths", boards: [
      { id: "board", template },
      { id: "source", kind: "psu", voltage: "5V", props: { outputVoltageV: 5, maxCurrentA: 1 }, pins: { right: [{ id: "VCC", role: "power_vcc", voltage: "5V" }, { id: "GND", role: "gnd" }] } },
      { id: "load", kind: "resistor", props: { resistanceOhms: 330 } },
    ], wires: [
      { id: "input", from: "source.VCC", to: `board.${stage.input.pinId}` },
      { from: "source.GND", to: `board.${stage.input.returnPinId}` },
      { id: "output", from: `board.${stage.output.pinId}`, to: "load.A" },
      { from: "load.B", to: `board.${stage.output.returnPinId}` },
    ] });
    const simulation = simulateDiagram(d, input);
    expect(simulation.converged, template).toBe(true);
    expect(simulation.shortCircuit, template).toBe(false);
    expect(simulation.pinVoltages[`board.${stage.output.pinId}`], template).toBeGreaterThan(3.2);
    expect(simulation.wireStates.output?.currentMa, template).toBeGreaterThan(9);
    const outputMa = simulation.wireStates.output!.currentMa;
    const vin = simulation.pinVoltages[`board.${stage.input.pinId}`]! - simulation.pinVoltages[`board.${stage.input.returnPinId}`]!;
    const vout = simulation.pinVoltages[`board.${stage.output.pinId}`]! - simulation.pinVoltages[`board.${stage.output.returnPinId}`]!;
    const expectedInputMa = stage.topology === "linear" ? outputMa : outputMa * vout / (vin * stage.efficiency);
    expect(Math.abs(simulation.wireStates.input!.currentMa - expectedInputMa), template).toBeLessThan(.05);
    expect(simulation.powerValidity?.valid, template).toBe(false);
    expect(simulation.alerts.some(alert => alert.code === "profile-unknown"), template).toBe(true);
  });

  it.each(records.map(record => record.id))("charges supplied GPIO current upstream on %s", template => {
    const { board, p } = fixture(template);
    const gpio = board.pins.find(pin => !pin.unused && isPartGpioPin(board,pin));
    if (!gpio) throw new Error(`Missing driveable GPIO on ${template}`);
    const d = normalizeWiringSpec({ title: "Synthetic GPIO load, unknown assembly draw retained", boards: [
      { id: "board", template }, { id: "load", kind: "resistor", props: { resistanceOhms: 330 } },
    ], wires: [{ id: "gpio-load", from: `board.${gpio.id}`, to: "load.A" }, { from: "load.B", to: `board.${p.logic!.returnPinId}` }] });
    const low = simulateDiagram(d, { ...input, mcuUsbPower: { board: true }, gpioDrive: { [`board.${gpio.id}`]: "low" } });
    const high = simulateDiagram(d, { ...input, mcuUsbPower: { board: true }, gpioDrive: { [`board.${gpio.id}`]: "high" } });
    expect(high.converged, template).toBe(true);
    expect(high.wireStates["gpio-load"]!.currentMa,template).toBeGreaterThan(8);
    expect(high.totalInputPowerMw!,template).toBeGreaterThan(low.totalInputPowerMw! + 20);
    expect(high.powerValidity!.valid,template).toBe(false);
  });

  it.each(records.map(record => record.id))("retains a supplied USB-toggle route for %s", template => {
    const { p } = fixture(template);
    const d = normalizeWiringSpec({ title: "Authored USB source", boards: [
      { id: "board", template }, { id: "load", kind: "resistor", props: { resistanceOhms: 330 } },
    ], wires: [{ from: `board.${p.logic!.supplyPinId}`, to: "load.A" }, { from: "load.B", to: `board.${p.logic!.returnPinId}` }] });
    const off = simulateDiagram(d, { ...input, mcuUsbPower: { board: false } });
    const on = simulateDiagram(d, { ...input, mcuUsbPower: { board: true } });
    expect(on.converged, template).toBe(true);
    expect(on.pinVoltages[`board.${p.logic!.supplyPinId}`], template).toBeGreaterThan(3.2);
    expect((off.pinVoltages[`board.${p.logic!.supplyPinId}`] ?? 0), template).toBeLessThan(.1);
  });

  it.each(records.flatMap(record => fixture(record.id).board.pins.filter(pin=>pin.role==="usb_power").map(pin => ({template:record.id,usbPin:pin.id}))))("accepts a real bundled supply at $template.$usbPin without a second implicit source", ({template,usbPin}) => {
    const { p } = fixture(template);
    const bench = getAllComponentTemplates().find(template => template.templateId === "bench-psu")!.spec;
    const d = normalizeWiringSpec({ title: "Explicit USB source replaces toggle fixture", boards: [
      { ...bench, id: "source" }, { id: "board", template }, { id: "load", kind: "resistor", props: { resistanceOhms: 330 } },
    ], wires: [{ id: "usb-feed", from: "source.USB", to: `board.${usbPin}` },
      { from: `board.${p.logic!.supplyPinId}`, to: "load.A" }, { from: "load.B", to: `board.${p.logic!.returnPinId}` }] });
    const s = simulateDiagram(d,{...input,mcuUsbPower:{board:true}});
    expect(s.converged,`${template}.${usbPin}`).toBe(true);
    expect(s.pinVoltages[`board.${p.logic!.supplyPinId}`]!,`${template}.${usbPin}`).toBeGreaterThan(3.2);
    expect(s.psuChannels!["source.USB"]!.currentMa,`${template}.${usbPin}`).toBeGreaterThan(5);
    expect(s.sourcePower!.filter(source => source.boardId === "board"),`${template}.${usbPin}`).toHaveLength(0);
    expect(s.alerts.some(alert => alert.message.includes("mutually exclusive external supply"))).toBe(false);
    for(const other of p.inputPaths!.filter(path => path.fromPinId!==usbPin)) {
      expect(Math.abs(s.pinVoltages[`board.${other.fromPinId}`] ?? 0),`${template}.${other.fromPinId} reverse blocking`).toBeLessThan(.01);
    }
  });

  it.each(records.filter(record=>record.id.startsWith("seeed/")||record.id==="espressif/esp32-c3-supermini").map(record=>record.id))("does not invent USB reverse protection on a raw VBUS header: %s",template=>{
    const {p}=fixture(template),stage=p.converters[0]!;
    const d=normalizeWiringSpec({title:"Raw VBUS is a shared net, not an ideal diode",boards:[{id:"board",template},source("five",5)],wires:[{from:"five.VCC",to:`board.${stage.input.pinId}`},{from:"five.GND",to:`board.${stage.input.returnPinId}`}]});
    const s=simulateDiagram(d,{...input,mcuUsbPower:{board:false}});
    expect(s.pinVoltages[`board.${p.usbSource!.pinId}`]!).toBeGreaterThan(4.9);
    expect(p.inputPaths).toEqual([]);
  });

  const source = (id: string, volts: number) => ({id,kind:"psu",voltage:`${volts}V`,props:{outputVoltageV:volts,maxCurrentA:1},pins:{right:[{id:"VCC",role:"power_vcc",voltage:`${volts}V`},{id:"GND",role:"gnd"}]}});
  const exclusiveRecords = records.filter(record => fixture(record.id).p.exclusiveInputs);
  it.each(exclusiveRecords.map(record=>record.id))("supports manufacturer alternative3V3 supply on %s without generating5V",template=>{
    const {board,p}=fixture(template),stage=p.converters[0]!;
    const gpio=board.pins.find(pin=>!pin.unused&&isPartGpioPin(board,pin))!;
    const d=normalizeWiringSpec({title:"Documented external3V3 supply alternative",boards:[{id:"board",template},source("three",3.3),{id:"load",kind:"resistor",props:{resistanceOhms:330}}],wires:[
      {from:"three.VCC",to:`board.${stage.output.pinId}`},{from:"three.GND",to:`board.${stage.output.returnPinId}`},
      {from:`board.${gpio.id}`,to:"load.A"},{from:"load.B",to:`board.${stage.output.returnPinId}`}]});
    const s=simulateDiagram(d,{...input,mcuUsbPower:{board:false},gpioDrive:{[`board.${gpio.id}`]:"high"}});
    expect(s.boardStates.board!.active,template).toBe(true);
    expect(s.pinVoltages["load.A"]!,template).toBeGreaterThan(3);
    expect(Math.abs(s.pinVoltages[`board.${stage.input.pinId}`]??0),template).toBeLessThan(.01);
    expect(s.alerts.some(alert=>alert.code==="profile-backfeed"),template).toBe(false);
    expect(s.powerValidity!.valid).toBe(false);
  });
  it.each(exclusiveRecords.flatMap(record => ["five+three","usb+five","cable+three"].map(method => ({template:record.id,method}))))("diagnoses $method on mutually exclusive carrier $template",({template,method})=>{
    const {p}=fixture(template), stage=p.converters[0]!;
    const bench=getAllComponentTemplates().find(template=>template.templateId==="bench-psu")!.spec;
    const boards:unknown[]=[{id:"board",template}],wires:unknown[]=[];
    if(method!=="cable+three"){
      boards.push(source("five",5));wires.push({from:"five.VCC",to:`board.${stage.input.pinId}`},{from:"five.GND",to:`board.${stage.input.returnPinId}`});
    }
    if(method!=="usb+five"){
      boards.push(source("three",3.3));wires.push({from:"three.VCC",to:`board.${stage.output.pinId}`},{from:"three.GND",to:`board.${stage.output.returnPinId}`});
    }
    if(method==="cable+three"){
      boards.push({...bench,id:"host"});wires.push({from:"host.USB",to:`board.${p.usbSource!.pinId}`});
    }
    const d=normalizeWiringSpec({title:"Manufacturer supply method restriction",boards,wires});
    const result=simulateDiagram(d,{...input,mcuUsbPower:{board:method!=="five+three"}});
    expect(result.alerts.some(alert=>alert.code==="profile-range"&&alert.message.includes("mutually exclusive external supply")),`${template}/${method}`).toBe(true);
    expect(result.powerValidity!.valid).toBe(false);
  });

  it("does not count a same-board repeated3V3 jumper as an external supply",()=>{
    const template="espressif/esp32-s3-devkitc-1-n16r8";
    const d=normalizeWiringSpec({title:"Same board copper jumper",boards:[{id:"board",template}],wires:[{from:"board.3V3",to:"board.3V3_2"}]});
    const s=simulateDiagram(d,{...input,mcuUsbPower:{board:true}});
    expect(s.alerts.some(alert=>alert.message.includes("mutually exclusive external supply"))).toBe(false);
  });

  it("retains supply exclusivity through an external series resistor",()=>{
    const template="espressif/esp32-s3-devkitc-1-n16r8";
    const d=normalizeWiringSpec({title:"Supply methods with series feed",boards:[{id:"board",template},source("five",5),source("three",3.3),{id:"feed",kind:"resistor",props:{resistanceOhms:1}}],
      wires:[{from:"five.VCC",to:"board.5V"},{from:"five.GND",to:"board.GND"},{from:"three.VCC",to:"feed.A"},{from:"feed.B",to:"board.3V3"},{from:"three.GND",to:"board.GND"}]});
    const s=simulateDiagram(d,{...input,mcuUsbPower:{board:false}});
    expect(s.alerts.some(alert=>alert.message.includes("mutually exclusive external supply"))).toBe(true);
  });

  it("does not invent automatic USB alongside an external feed through a series resistor",()=>{
    const template="espressif/esp32-s3-devkitc-1-n16r8";
    const d=normalizeWiringSpec({title:"Automatic USB yields to an indirect external supply",boards:[{id:"board",template},source("five",5),{id:"feed",kind:"resistor",props:{resistanceOhms:1}}],
      wires:[{from:"five.VCC",to:"feed.A"},{from:"feed.B",to:"board.5V"},{from:"five.GND",to:"board.GND"}]});
    const s=simulateDiagram(d,{...input,requireExplicitPowerSource:false,mcuUsbPower:{}});
    expect(s.sourcePower!.some(source=>source.boardId==="board")).toBe(false);
    expect(s.alerts.some(alert=>alert.message.includes("mutually exclusive external supply"))).toBe(false);
  });

  it("distinguishes C5 and XIAO switching regulators from the C61/S3 linear regulators", () => {
    for (const id of ["espressif/esp32-c5-devkitc-1-v1-2-n8r8", "seeed/xiao-esp32s3", "seeed/xiao-esp32c6", "seeed/xiao-esp32c5"]) {
      expect(fixture(id).p.converters[0]!.topology).toBe("switching");
    }
    for (const id of ["espressif/esp32-c61-devkitc-1-v2-0-n8r2", "espressif/esp32-s3-devkitc-1-n16r8"]) {
      expect(fixture(id).p.converters[0]!.topology).toBe("linear");
    }
    expect(fixture("espressif/esp32-devkitc-v4-wroom-32e").p.converters[0]!.dropoutV).toBe(1.2);
  });

  it("does not invent chip/module radio-mode currents for an unmeasured carrier", () => {
    for (const record of records) {
      const p = fixture(record.id).p;
      expect(p.selectedMode).toBe("uncharacterized");
      expect(p.modes.map(mode => mode.id)).toEqual(["uncharacterized"]);
      expect(p.evidence?.basis).toBe("estimate");
    }
  });
});
