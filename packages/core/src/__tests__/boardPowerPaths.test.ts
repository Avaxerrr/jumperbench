import {describe,it,expect} from 'vitest';
import {DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram,computePowerAccounting,PowerProfileSchema,validatePowerProfileForPins,type PowerProfileInput,type WiringSpecInput} from '../index.js';

const profile=():Extract<PowerProfileInput,{kind:'system'}>=>({version:1,kind:'system',selectedMode:'on',modes:[{id:'on',loads:[{id:'own',pinId:'V3',returnPinId:'GND',nominalVoltageV:3.3,minVoltageV:1,maxVoltageV:3.6,model:{type:'constant-current',typicalMa:10,peakMa:10}}]}],connections:[],
 usbSource:{pinId:'USB',returnPinId:'GND',voltageV:5,resistanceOhms:.1},
 inputPaths:[{id:'usb-diode',fromPinId:'USB',toPinId:'V5',forwardVoltageV:.3,resistanceOhms:.1}],
 converters:[{id:'ldo',input:{pinId:'V5',returnPinId:'GND',minVoltageV:3,maxVoltageV:12},output:{pinId:'V3',returnPinId:'GND',voltageV:3.3},topology:'linear',efficiency:1,quiescentMa:1,dropoutV:.2,outputResistanceOhms:.05}],
 logic:{supplyPinId:'V3',returnPinId:'GND',minVoltageV:2.7,maxVoltageV:3.6,outputResistanceOhms:25}});
const board=(p=profile())=>({id:'board',kind:'mcu',pins:{left:[{id:'USB',role:'usb_power' as const,voltage:'5V'},{id:'V5',role:'power_5v' as const},{id:'V3',role:'power_3v3' as const},{id:'GND',role:'gnd' as const},{id:'D0',role:'gpio' as const}]},powerProfile:p});
const run=(spec:Omit<WiringSpecInput,'title'>,patch={})=>simulateDiagram(normalizeWiringSpec({title:'Declared board path regression',...spec}),{...DEFAULT_SIMULATION_INPUT,powered:true,...patch});
describe('Declared board power paths',()=>{
 it('supplies an explicitly declared virtual USB through diode and LDO, conserving source current',()=>{
  const s=run({boards:[board()],wires:[]});
  expect(s.converged).toBe(true);expect(s.boardStates.board!.voltageV).toBeCloseTo(3.2995,5);
  expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.currentMa).toBeCloseTo(11,1);
  expect(s.pinVoltages['board.USB']!-s.pinVoltages['board.V5']!).toBeCloseTo(.3011,3);
 });
 it('honors USB OFF and explicit-power mode, without an invented parallel supply',()=>{
  for(const patch of [{mcuUsbPower:{board:false}},{requireExplicitPowerSource:true}]){
   const s=run({boards:[board()],wires:[]},patch);expect(s.sourcePower??[]).toHaveLength(0);expect(s.boardStates.board!.active).toBe(false);
  }
 });
 it('external 5V input blocks reverse USB current and suppresses automatic USB',()=>{
  const s=run({boards:[board(),{id:'supply',kind:'psu',props:{outputVoltageV:5,maxCurrentA:2}}],wires:[{from:'supply.V5',to:'board.V5'},{from:'supply.GND',to:'board.GND'}]});
  expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('supply');
  expect(s.pinVoltages['board.V3']).toBeGreaterThan(3.29);
  expect(s.pinVoltages['board.USB']??0).toBeLessThan(.01);
 });
 it('a wired bundled USB source replaces the host fixture and toggles off',()=>{
  const spec:Omit<WiringSpecInput,'title'>={boards:[board(),{id:'usb',kind:'psu',catalogId:'psu-usb-5v'}],wires:[{from:'usb.USB',to:'board.USB'}]};
  // Use an explicit USB-only fixture independent of catalog IDs.
  spec.boards![1]={id:'usb',kind:'psu',voltage:'5V',pins:{left:[{id:'USB',role:'usb_power',voltage:'5V'}]},props:{outputVoltageV:5,maxCurrentA:2}};
  const s=run(spec);expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('usb');expect(s.pinVoltages['board.V3']).toBeGreaterThan(3.29);
  const off=run(spec,{mcuUsbPower:{board:false}});expect(off.boardStates.board!.active).toBe(false);
 });
 it('manual GPIO external demand is charged upstream through the selected path',()=>{
  const s=run({boards:[board(),{id:'r',kind:'resistor',value:'330',props:{resistanceOhms:330}}],wires:[{from:'board.D0',to:'r.A'},{from:'r.B',to:'board.GND'}]},{gpioDrive:{'board.D0':'high'}});
  expect(s.converged).toBe(true);expect(s.sourcePower![0]!.currentMa).toBeGreaterThan(20);
 });
 it('linear dropout tracking predicts reduced output and flags its approximation',()=>{
  const p=profile();p.usbSource!.voltageV=3.4;p.inputPaths![0]!.forwardVoltageV=0;p.converters![0]!.dropoutBehavior='track-input';
  const s=run({boards:[board(p)],wires:[]});expect(s.converged).toBe(true);expect(s.pinVoltages['board.V3']!-s.pinVoltages['board.GND']!).toBeCloseTo(3.1973,2);
  expect(s.alerts.some(a=>a.code==='profile-range'&&a.message.includes('dropout approximation'))).toBe(true);
  expect(s.sourcePower![0]!.currentMa).toBeCloseTo(11,1);
 });
 it('accepts unknown rail capacity and rejects malformed paths/supply pins',()=>{
  expect(PowerProfileSchema.safeParse(profile()).success).toBe(true);
  const p=profile();p.inputPaths![0]!.toPinId='missing';expect(validatePowerProfileForPins(p,['USB','V5','V3','GND','D0'])).not.toHaveLength(0);
  p.inputPaths![0]!.toPinId='USB';expect(PowerProfileSchema.safeParse(p).success).toBe(false);
  const bad=profile();bad.inputPaths!.push({...bad.inputPaths![0]!});expect(PowerProfileSchema.safeParse(bad).success).toBe(false);
 });
 it('parallel chip demand remains charged while unknown overhead invalidates a complete watt result',()=>{
  const p=profile();p.modes![0]!.loads.push({...p.modes![0]!.loads[0]!,id:'overhead',model:{type:'unknown',reason:'Board LED and switching overhead not characterized'}});
  const spec={title:'Parallel known and unknown demand',boards:[board(p)],wires:[]};
  const s=run(spec);expect(s.sourcePower![0]!.currentMa).toBeCloseTo(11,1);expect(s.powerValidity?.valid).toBe(false);expect(s.alerts.some(a=>a.code==='profile-unknown')).toBe(true);
  const report=computePowerAccounting(normalizeWiringSpec(spec),{...DEFAULT_SIMULATION_INPUT,powered:true});expect(report.complete).toBe(false);expect(report.loads.some(l=>l.id.endsWith(':own')&&l.typicalMa===10)).toBe(true);expect(report.unknownLoads).not.toHaveLength(0);
 });
 it.each([5,7,9,12])('an input selector blocks the USB branch above its configured VIN threshold, VIN=%s',vin=>{
  const p=profile();p.inputPaths![0]!.forwardVoltageV=0;p.inputPaths![0]!.enableBelow={pinId:'VIN',returnPinId:'GND',voltageV:6.6};
  p.converters!.push({id:'vin-regulator',input:{pinId:'VIN',returnPinId:'GND',minVoltageV:6.6,maxVoltageV:12},output:{pinId:'V5',returnPinId:'GND',voltageV:5},topology:'linear',efficiency:1,quiescentMa:2,dropoutV:1,outputResistanceOhms:.05});
  const b=board(p);b.pins.left.push({id:'VIN',role:'power_vin' as 'power_5v'});
  const s=run({boards:[b,{id:'source',kind:'psu',props:{outputVoltageV:vin,maxCurrentA:2}}],wires:[{id:'feed',from:'source.V5',to:'board.VIN'},{from:'source.GND',to:'board.GND'}]},{mcuUsbPower:{board:true}});
  expect(s.converged).toBe(true);expect(s.pinVoltages['board.V3']).toBeGreaterThan(3.29);
  const usb=s.sourcePower!.find(source=>source.boardId==='board')!,external=s.sourcePower!.find(source=>source.boardId==='source')!;
  expect(usb).toBeDefined();expect(external).toBeDefined();
  if(vin<6.6){expect(usb.currentMa).toBeCloseTo(11,1);expect(Math.abs(external.currentMa)).toBeLessThan(.01);}
  else{expect(Math.abs(usb.currentMa)).toBeLessThan(.01);expect(external.currentMa).toBeCloseTo(13,1);}
 });
});
