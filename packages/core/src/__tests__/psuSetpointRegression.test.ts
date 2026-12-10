import {describe,it,expect} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,DEFAULT_SIMULATION_INPUT,boardToLibrarySpec,runPowerTimeline,type WiringSpecInput} from '../index.js';
import {resolvePartPowerSource} from '../parts/power.js';
import {getPsuOutputVoltage} from '../powerSupply.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const wire=(from:string,to:string)=>({from,to,electrical:{resistanceOhms:.001}});
const circuit=(voltage:number|string):WiringSpecInput=>({title:'Explicit PSU setpoint',boards:[{id:'p',kind:'psu',voltage:'5V',props:{outputVoltageV:voltage,internalResistanceOhms:.001,maxCurrentA:2},pins:{right:[{id:'V',role:'power_vcc',voltage:'5V'},{id:'G',role:'gnd'}]}},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('p.V','r.A'),wire('r.B','p.G')]});
describe('Generic PSU explicit setpoints',()=>{
 it.each([0,.1,2,3.3,5,12,48,'0','2'])('uses requested %s V rather than stale serialized5V pin metadata',voltage=>{
  const diagram=normalizeWiringSpec(circuit(voltage)),s=simulateDiagram(diagram,input),board=diagram.boards[0]!,v=Number(voltage);
  expect(s.converged).toBe(true);expect(s.pinVoltages['r.A']!-s.pinVoltages['p.G']!).toBeCloseTo(v*100/100.003,2);
  expect(s.totalCurrentMa).toBeCloseTo(v/100.003*1000,1);expect(resolvePartPowerSource(board,'V')!.voltageV).toBe(v);expect(s.boardStates.p!.voltageV).toBe(v);
  const reload=normalizeWiringSpec({title:'Saved explicit setpoint',boards:[{id:'p',...boardToLibrarySpec(board)}]});expect(getPsuOutputVoltage(reload.boards[0]!)).toBe(v);
 });
 it('changes voltage and source energy at each exact event boundary including a true0V interval',()=>{
  const spec=circuit(5),before=JSON.stringify(spec),result=runPowerTimeline(spec,input,{durationSeconds:3,stepSeconds:3,events:[{timeSeconds:1,componentProps:{p:{outputVoltageV:2}}},{timeSeconds:2,componentProps:{p:{outputVoltageV:0}}}]});
  expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,1,2,3]);expect(result.samples[0]!.inputPowerMw).toBeCloseTo(250,1);expect(result.samples[1]!.inputPowerMw).toBeCloseTo(40,1);expect(result.samples[2]!.inputPowerMw).toBeLessThan(.001);
  expect(result.energyWh).toBeCloseTo((.25+.04)/3600,7);expect(JSON.stringify(spec)).toBe(before);
 });
 it.each([-1,49,'not a voltage','',true])('rejects an invalid configured voltage %s rather than silently reverting to5V',voltage=>{
  const spec=circuit(voltage as string|number);expect(()=>simulateDiagram(normalizeWiringSpec(spec),input)).toThrow(/PSU output voltage/);
 });
 it('keeps independent bench channels authoritative over unrelated generic output properties',()=>{
  const diagram=normalizeWiringSpec({title:'Bench precedence',boards:[{id:'p',catalogId:'bench-psu',props:{outputVoltageV:48,dcVoltageV:2,barrelVoltageV:9}}]});const board=diagram.boards[0]!;
  expect(getPsuOutputVoltage(board,board.pins.find(p=>p.id==='V5')!)).toBe(2);expect(getPsuOutputVoltage(board,board.pins.find(p=>p.id==='USB')!)).toBe(5);
 });
});
