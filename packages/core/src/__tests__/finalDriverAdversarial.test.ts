import {describe,expect,it} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,evaluateProposedWire,DEFAULT_SIMULATION_INPUT,type WiringSpecInput} from '../index.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source=(id:string,v:number):WiringSpecInput['boards'][number]=>({id,kind:'psu',props:{outputVoltageV:v,internalResistanceOhms:.01,maxCurrentA:1},pins:{right:[{id:'V',role:'power_vcc',voltage:`${v}V`},{id:'G',role:'gnd'}]}});
const w=(from:string,to:string)=>({from,to,electrical:{resistanceOhms:.01}});
describe('independent final driver electrical guardrails',()=>{
 it('does not report a TB6612 undefinedPWMinput as a clean knownBRAKEstate',()=>{
  const spec:WiringSpecInput={title:'Undefined PWM input',boards:[source('motor',5),source('logic',3.3),source('pwm',1.65),{id:'d',template:'adafruit/tb6612-breakout-2448',props:{currentData:'configured'}},{id:'r',kind:'resistor',props:{resistanceOhms:1000}}],wires:[w('motor.V','d.VM'),w('motor.G','d.GND'),w('logic.V','d.VCC'),w('logic.G','d.GND'),w('pwm.V','d.PWMA'),w('pwm.G','d.GND'),w('logic.V','d.AIN1'),w('d.AIN2','d.GND'),w('d.A1','r.A'),w('r.B','d.A2')]};
  const sim=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(sim.alerts.some(a=>a.boardId==='d'&&a.code==='profile-range'&&/PWM|undefined/i.test(a.message))).toBe(true);
  expect(sim.boardStates.d?.detail).toContain('UNDEFINED');
 });
 it('diagnoses a wired PCA9685 OE voltage between its guaranteed logic thresholds',()=>{
  const spec:WiringSpecInput={title:'Undefined OE input',boards:[source('logic',5),source('oe',2.5),{id:'p',template:'nxp/pca9685pw-tssop28',props:{channel0Duty:1}},{id:'r',kind:'resistor',props:{resistanceOhms:1000}}],wires:[w('logic.V','p.VDD'),w('logic.G','p.VSS'),w('oe.V','p.OE'),w('oe.G','p.VSS'),w('p.LED0','r.A'),w('r.B','p.VSS')]};
  const sim=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(sim.alerts.some(a=>a.boardId==='p'&&a.code==='profile-range'&&/OE/.test(a.message))).toBe(true);
 });
 it('accepts a separate3V3pullup on a HiZopendrainoutput without treating it as a5Vlogic supply bond',()=>{
  const spec:WiringSpecInput={title:'Separate open-drain pullup',boards:[source('logic',5),source('pull',3.3),{id:'p',template:'nxp/pca9685pw-tssop28',props:{outputDriver:'open-drain',channel0Duty:1,logicCurrentMa:0}},{id:'r',kind:'resistor',props:{resistanceOhms:1000}}],wires:[w('logic.V','p.VDD'),w('logic.G','p.VSS'),w('pull.G','p.VSS'),w('pull.V','r.B'),w('p.OE','p.VSS')]};
  const d=normalizeWiringSpec(spec);expect(evaluateProposedWire(d,'r.A','p.LED0')).toEqual({status:'ok'});
  spec.wires!.push(w('r.A','p.LED0'));const sim=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(sim.converged).toBe(true);expect(sim.pinVoltages['p.LED0']).toBeCloseTo(3.3,2);
  expect(sim.sourcePower?.find(s=>s.boardId==='pull')?.currentMa).toBeLessThan(.001);
 });
});
