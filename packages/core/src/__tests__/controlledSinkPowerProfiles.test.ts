import {describe,it,expect} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,DEFAULT_SIMULATION_INPUT,type WiringSpecInput} from '../index.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source=(id:string,v:number):WiringSpecInput['boards'][number]=>({id,kind:'psu',voltage:`${v}V`,props:{outputVoltageV:v,internalResistanceOhms:.001,maxCurrentA:10},pins:{right:[{id:'V',role:'power_vcc',voltage:`${v}V`},{id:'G',role:'gnd'}]}});
const load=(id='load',ma=20):WiringSpecInput['boards'][number]=>({id,kind:'module',pins:{left:[{id:'VCC',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'run',modes:[{id:'run',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:5,minVoltageV:1,maxVoltageV:15,model:{type:'constant-current',typicalMa:ma,peakMa:ma}}]}]}});
const wire=(id:string,from:string,to:string)=>({id,from,to,electrical:{resistanceOhms:.001}});
const solve=(spec:WiringSpecInput)=>simulateDiagram(normalizeWiringSpec(spec),input);
describe('Configured loads across live semiconductor return paths',()=>{
 it.each([false,true])('ULN sink active=%s closes only its controlled return and charges the real12V supply',on=>{
  const s=solve({title:'ULN switched CC load',boards:[source('p',12),source('drive',on?3.3:0),load(),{id:'d',template:'ti/uln2003an-pdip16'}],wires:[wire('feed','p.V','load.VCC'),wire('return','load.GND','d.OUT1'),wire('g','d.GND','p.G'),wire('input','drive.V','d.IN1'),wire('ig','drive.G','d.GND'),wire('com','p.V','d.COM')]});
  expect(s.converged).toBe(true);expect(s.wireStates.feed!.currentMa).toBeCloseTo(on?20:0,2);expect(s.boardStates.load!.active).toBe(on);expect(s.sourcePower!.some(p=>p.boardId==='d')).toBe(false);if(on)expect(s.powerValidity!.valid).toBe(true);
 });
 it.each([false,true])('MOSFET gate high=%s closes a profiledload return without making a hidden power source',on=>{
  const s=solve({title:'MOS switched CC load',boards:[source('p',12),source('drive',on?5:0),load(),{id:'d',template:'infineon/irlz44npbf-to220'}],wires:[wire('feed','p.V','load.VCC'),wire('return','load.GND','d.D'),wire('s','d.S','p.G'),wire('gate','drive.V','d.G'),wire('gg','drive.G','d.S')]});
  expect(s.converged).toBe(true);expect(s.wireStates.feed!.currentMa).toBeCloseTo(on?20:0,2);expect(s.boardStates.load!.active).toBe(on);expect(s.sourcePower!.some(p=>p.boardId==='d')).toBe(false);if(on)expect(s.powerValidity!.valid).toBe(true);
 });
 it.each([{led:false,shunt:false,on:false},{led:true,shunt:false,on:true},{led:true,shunt:true,on:false}])('isolated optocoupler LED=$led/base shunt=$shunt controls a5mAprofile without bonding K/E',({led,shunt,on})=>{
  const s=solve({title:'Optical switched CC load',boards:[source('p',12),source('led',led?5:0),load('load',5),{id:'r',kind:'resistor',props:{resistanceOhms:370}},{id:'d',template:'vishay/4n35-dip6'}],wires:[wire('feed','p.V','load.VCC'),wire('return','load.GND','d.C'),wire('e','d.E','p.G'),wire('led','led.V','r.A'),wire('a','r.B','d.A'),wire('k','d.K','led.G'),...(shunt?[wire('shunt','d.B','d.E')]:[])]});
  expect(s.converged).toBe(true);expect(s.wireStates.feed!.currentMa).toBeCloseTo(on?5:0,2);expect(s.boardStates.load!.active).toBe(on);expect(s.pinIslandIds['d.K']).not.toBe(s.pinIslandIds['d.E']);if(on)expect(s.powerValidity!.valid).toBe(true);
 });
 it.each([{template:'vishay/bzx55c5v1-tap-do35',ma:5,clamp:5.1},{template:'vishay/smbj5v0a-e3-52-smb',ma:10,clamp:7.07}])('$template permits a current-limited reverse-avalanche return without treating the device as a copper bond',({template,ma,clamp})=>{
  const s=solve({title:'Avalanche CC return',boards:[source('p',12),load('load',ma),{id:'d',template}],wires:[wire('feed','p.V','load.VCC'),wire('return','load.GND','d.K'),wire('a','d.A','p.G')]});expect(s.converged).toBe(true);expect(s.wireStates.feed!.currentMa).toBeCloseTo(ma,2);expect(s.pinVoltages['d.K']!-s.pinVoltages['d.A']!).toBeCloseTo(clamp,2);expect(s.sourcePower!.some(p=>p.boardId==='d')).toBe(false);
  if(template.includes('smbj'))expect(s.powerValidity!.valid).toBe(false);else expect(s.powerValidity!.valid).toBe(true);
 });
 it.each(['vishay/bzx55c5v1-tap-do35','vishay/smbj5v0a-e3-52-smb'])('%s below-breakdown compliance never reports a clean delivered20mA point',template=>{
  const s=solve({title:'Insufficient avalanche compliance',boards:[source('p',4),load(),{id:'d',template}],wires:[wire('feed','p.V','load.VCC'),wire('return','load.GND','d.K'),wire('a','d.A','p.G')]});expect(s.wireStates.feed!.currentMa<.001||s.powerValidity!.valid===false).toBe(true);if(s.converged===false)expect(s.powerValidity!.valid).toBe(false);
 });
});
