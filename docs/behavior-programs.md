# Executable behavior programs

A board's optional `behaviorProgram` runs during **Power scenarios & validation**.
The program reads modeled terminals and configured inputs, drives supplied GPIO,
selects operating modes, changes component properties and sends device commands.
Those changes affect the following DC operating point and source energy.
This interpreter does not run compiled firmware binaries or an operating system.

Expand **Behavior program** in the Inspector, enter JSON and apply it. The program
is saved with the circuit, undo history and My Library board. Opening a scenario
uses a frozen copy; execution does not change the working circuit or real hardware.

```json
{
  "version": 1,
  "label": "One-second GPIO blink",
  "instructions": [
    {"op":"write","pinId":"GPIO4","value":"high"},
    {"op":"wait","seconds":1},
    {"op":"write","pinId":"GPIO4","value":"low"},
    {"op":"wait","seconds":1},
    {"op":"jump","target":0}
  ]
}
```

Replace `GPIO4` with a canonical GPIO contact on the chosen board. The board needs
a modeled, connected logic supply; an output never creates its own power source.
The interpreter schedules exact wait endpoints between regular samples. It runs
after device state settles at each operating point, without advancing timers or
integrating energy again during nonlinear solver iterations.

| Instruction | Fields and behavior |
| --- | --- |
| `set` | `register`, `value` (number or `{register:"name"}`) |
| `math` | `register`, `left`, `right`, `operator`: add/subtract/multiply/divide/min/max |
| `read` | Local `pinId`, optional local `returnPinId`, destination `register`, `mode`: voltage/digital, optional `thresholdV`. Default return is the first ground; default threshold is half the board's declared minimum voltage. |
| `input` | Numeric/boolean property `key`, destination `register`, optional `boardId` |
| `write` | Local GPIO `pinId`, `value`: high/low/toggle |
| `mode` | Own `modeId` from the electrical power profile |
| `property` | `key`, primitive `value`, optional target `boardId` |
| `command` | `domain`: charger/protection/management, typed `value`, optional target `boardId` |
| `wait` | Positive `seconds`, minimum 1 ns |
| `branch` | `register`, comparison `operator`: eq/ne/lt/le/gt/ge, numeric `value`, zero-based `target` |
| `jump` | Zero-based instruction `target` |
| `halt` | Stops execution until a configured power-loss reset |

Unset registers read as zero. `registers` may supply initial numeric values.
`enabled` defaults true. `resetOnPowerLoss` defaults true: loss of modeled board
power resets registers and the instruction pointer and clears GPIO writes owned by
the program. When false, state survives and execution resumes on restored power;
waits use absolute scenario time, including the power-off interval.

Programs have at most 512 instructions, 128 registers, 4,096 instructions per wake
and a lifetime limit of 10¹² instructions. Registers must remain finite within
±10¹². Loops must yield with `wait` or halt. Missing/isolated input voltages,
invalid arithmetic, invalid properties and unsupported commands produce a program
fault. Output actions from a failed wake are discarded as one transaction. A trial
DC solve validates changed properties before they are committed to the scenario.
No JavaScript evaluation, network or filesystem instructions are exposed.
Pin reads within one wake use that wake's solved operating point. Insert a `wait`
before reading back a newly driven output. Property and output changes are applied
together before the next solve.

The report includes program counter, registers, wake time, instruction count,
device states and diagnostics at each recorded operating point. Sample count
remains limited to 2,000 including inserted device/program boundaries.

Device command examples and their configured physical boundaries are described in
[charging and protection](charging-and-protection-models.md) and
[power management](power-management-models.md). To create a reproducible combined
bench, run `node examples/power-management-scenario.mjs` after building core.
Program execution has automated numerical tests; actual assembly current,
firmware workload and sensor calibration still require measurements.


[The threshold-controller example](../examples/behavior-controller-bench.json)
connects a powered ADC input to a real potentiometer divider. Its saved program
selects idle/run demand and switches a loaded GPIO above a 1.65 V threshold.
After building, `node examples/behavior-controller-scenario.mjs` runs two knob
changes and checks the resulting registers, power changes and source energy.
Advanced scenario events accept `potPosition:{boardId:0.75}` (normalized 0–1).
