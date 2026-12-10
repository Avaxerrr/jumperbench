import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {DEFAULT_SIMULATION_INPUT,runPowerTimeline} from '../packages/core/dist/index.js';

const circuit=JSON.parse(readFileSync(new URL('./power-management-bench.json',import.meta.url),'utf8'));
const options={durationSeconds:.5,stepSeconds:.01,events:[
 {timeSeconds:0,switchClosed:{adapter_switch:true},runtimeCommands:{poe:{management:[{type:'attach'}]}}},
 {timeSeconds:.01,runtimeCommands:{poe:{management:[{type:'classify',classId:'type1'}]}}},
 {timeSeconds:.05,runtimeCommands:{pd:{management:[{type:'request',offerId:'fixed9',voltageV:9,currentMa:1000}]}}},
 {timeSeconds:.2,switchClosed:{adapter_switch:false}},
]};
const result=runPowerTimeline(circuit,{...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true},options);
assert.equal(result.complete,true);
const states=result.samples.at(-1).runtimeStates;
assert.equal(states.pd.management.phase,'contract');
assert.equal(states.pd.management.contract.voltageV,9);
assert.equal(states.poe.management.phase,'powered');
assert.equal(states.pmic.management.selectedSourceId,'backup');
assert.equal(states.pmic.management.phase,'on');
assert.equal(result.samples[0].runtimeStates.pmic.management.selectedSourceId,'adapter');
assert.ok(result.energyWh>0);
console.table(result.samples.filter((sample,index)=>index===0||index===result.samples.length-1||[.05,.075,.13,.2,.223].some(t=>Math.abs(t-sample.timeSeconds)<1e-8)).map(sample=>({
 seconds:Number(sample.timeSeconds.toFixed(6)),input_mW:Number(sample.inputPowerMw.toFixed(3)),
 PD:sample.runtimeStates.pd.management.phase,PoE:sample.runtimeStates.poe.management.phase,
 PMIC:sample.runtimeStates.pmic.management.phase,selectedSource:sample.runtimeStates.pmic.management.selectedSourceId??'open',
})));
console.log(`PASS: ${result.samples.length} operating points, ${result.energyWh.toPrecision(7)} Wh. Parameters are configured assumptions.`);
if(result.issues.length)console.log('Model diagnostics:',result.issues);
