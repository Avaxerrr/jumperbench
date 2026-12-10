import {describe,it,expect} from 'vitest';
import {DEFAULT_SIMULATION_INPUT,normalizeWiringSpec,simulateDiagram,runPowerTimeline,getPartPowerSupport,type WiringSpecInput} from '../index.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const load:WiringSpecInput['boards'][number]={id:'load',kind:'module',pins:{left:[{id:'VIN',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'on',modes:[{id:'on',loads:[{id:'known',pinId:'VIN',returnPinId:'GND',nominalVoltageV:3.3,minVoltageV:1,maxVoltageV:3.6,model:{type:'constant-current',typicalMa:1,peakMa:1}}]}]}};
const fixture=(type:'pir'|'uart',props:Record<string,number|string|boolean>={}):WiringSpecInput=>({title:'Profile load on a real controlled output',boards:[
 {id:'d',template:type==='pir'?'adafruit/pir-motion-sensor-189':'adafruit/usb-ttl-serial-cable-954',props},
 {...structuredClone(load)},
 ...(type==='pir'?[{id:'s',kind:'psu',props:{outputVoltageV:5,internalResistanceOhms:.01}}]:[]),
],wires:[{id:'out',from:type==='pir'?'d.OUT':'d.TX',to:'load.VIN'},{from:'load.GND',to:'d.GND'},...(type==='pir'?[{from:'s.V5',to:'d.VCC'},{from:'s.GND',to:'d.GND'}]:[])]});
const run=(spec:WiringSpecInput)=>simulateDiagram(normalizeWiringSpec(spec),input);
describe('Controlled peripheral outputs support profile loads',()=>{
 it.each([true,false])('PIR configuredmotion=%s gates1mA load andchargesrealVCC',motion=>{
  const s=run(fixture('pir',{motionDetected:motion,currentData:'configured',idleCurrentMa:0}));expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.currentMa).toBeCloseTo(motion?1:0,3);expect(s.wireStates.out!.currentMa).toBeCloseTo(motion?1:0,2);
 });
 it('PIR timedwarm-up blocks outputprofile until the runtime goesHIGH',()=>{
  const r=runPowerTimeline(fixture('pir',{motionDetected:true,currentData:'configured',idleCurrentMa:0,warmupSeconds:.1}),input,{durationSeconds:.2,stepSeconds:.2});expect(r.complete).toBe(true);expect(r.samples[0]!.inputPowerMw).toBeLessThan(.001);expect(r.samples.find(s=>Math.abs(s.timeSeconds-.1)<1e-9)!.inputPowerMw).toBeGreaterThan(4.9);
 });
 it.each(['high','low','hi-z'])('UART configuredhostTX%s supports profile loads onlywhileactivelyHIGH',level=>{
  const s=run(fixture('uart',{hostConnected:true,txLevel:level,currentData:'configured',bridgeCurrentMa:0}));expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('d');expect(s.sourcePower![0]!.currentMa).toBeCloseTo(level==='high'?1:0,3);
 });
 it('UART hostdisconnected neverfabricates a primarysource orprofileloadenergy',()=>{
  const s=run(fixture('uart',{hostConnected:false,txLevel:'high'}));expect(s.sourcePower??[]).toHaveLength(0);expect(s.wireStates.out!.currentMa).toBeLessThan(.001);
 });
 it('an undervoltagehostfixture cannotgenerate3.3VTX from2Vinput',()=>{
  const s=run(fixture('uart',{hostConnected:true,hostVoltageV:2,txLevel:'high',currentData:'configured',bridgeCurrentMa:0}));expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.wireStates.out!.currentMa).toBeLessThan(.001);expect(s.boardStates.d!.active).toBe(false);
 });
 it('physicaldisabledUSBfeed suppresses an enabledhostfixture inphysics andavailability',()=>{
  const spec=fixture('uart',{hostConnected:true,txLevel:'high',currentData:'configured',bridgeCurrentMa:0});spec.boards!.push({id:'external',kind:'psu',props:{outputVoltageV:0}});spec.wires!.push({from:'external.V5',to:'d.USB'},{from:'external.GND',to:'d.GND'});
  const s=run(spec);expect(s.sourcePower?.every(source=>source.boardId!=='d')).toBe(true);expect(s.wireStates.out!.currentMa).toBeLessThan(.001);expect(s.pinVoltages['load.VIN']??0).toBeLessThan(.001);
 });
 it('a realwiredUSBfeed replaces thefixture andpaysforbothTXandredloads',()=>{
  const spec=fixture('uart',{hostConnected:false,txLevel:'high',currentData:'configured',bridgeCurrentMa:0});spec.boards!.push({id:'external',kind:'psu',props:{outputVoltageV:5,internalResistanceOhms:.01}},{id:'red',kind:'resistor',props:{resistanceOhms:1000}});spec.wires!.push({from:'external.V5',to:'d.USB'},{from:'external.GND',to:'d.GND'},{from:'d.USB_5V_OUT',to:'red.A'},{from:'red.B',to:'d.GND'});
  const s=run(spec);expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('external');expect(s.sourcePower![0]!.currentMa).toBeGreaterThan(5.9);
 });
 it.each(['pir','uart'] as const)('preserves unknown ownconsumption for%s whilemodelingknownoutputload',type=>{
  const spec=fixture(type,type==='pir'?{motionDetected:true}:{hostConnected:true}),d=normalizeWiringSpec(spec),s=simulateDiagram(d,input);expect(s.wireStates.out!.currentMa).toBeCloseTo(1,2);expect(getPartPowerSupport(d.boards[0]!).complete).toBe(false);expect(s.alerts.some(a=>a.code==='profile-unknown')).toBe(true);
 });
});
