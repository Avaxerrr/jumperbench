import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_SIMULATION_INPUT,runPowerTimeline} from '../packages/core/dist/index.js';

const circuit=JSON.parse(readFileSync(new URL('./behavior-controller-bench.json',import.meta.url),'utf8'));
const result=runPowerTimeline(circuit,{...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true,potPosition:{threshold:.25}},
  {durationSeconds:.3,stepSeconds:.3,events:[{timeSeconds:.1,potPosition:{threshold:.75}},{timeSeconds:.2,potPosition:{threshold:.25}}]});
assert.equal(result.complete,true,JSON.stringify(result.issues));
const at=time=>result.samples.find(sample=>Math.abs(sample.timeSeconds-time)<1e-9);
assert.ok(at(0).programStates.control.registers.level<1.65);
assert.ok(at(.1).programStates.control.registers.level>1.65);
assert.ok(at(.2).programStates.control.registers.level<1.65);
assert.ok(at(.1).inputPowerMw>at(0).inputPowerMw*5);
assert.ok(result.energyWh>0);
console.table(result.samples.map(sample=>({seconds:sample.timeSeconds,ADC_V:sample.programStates.control.registers.level,input_mW:sample.inputPowerMw})));
console.log(`PASS: ${result.samples.length} points, ${result.energyWh.toPrecision(7)} Wh. Configured software reference only.`);
