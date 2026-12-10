# Power contracts and ordered rails

Power management is an executable part of a system power profile. A timed run
advances its state, gates the actual circuit paths and converters, and accounts
for energy at the original primary source. A status label alone does not energize
a disconnected rail.

Search the catalog for **USB-PD negotiated source**, **PoE negotiated source** or
**PMIC source priority and rail sequence**. These three configured fixtures expose
explicit logical DC boundaries. They do not claim to be a selected controller IC,
physical connector or factory PMIC register image. Existing stock connector pinouts
are preserved. Edit their `powerProfile.management` data in the profile editor;
generic bench-supply properties do not control these fixtures.

## Run the example

Open `examples/power-management-bench.json` to inspect its independent source/load
circuits. After building core, run:

```sh
npm run build:core
node examples/power-management-scenario.mjs
```

The scenario requests a 9 V PD contract, attaches and classifies PoE, starts
dependent PMIC rails, then removes the preferred adapter so the configured backup
path must take over. It checks the resulting states and prints energy and boundary
samples. The automatic PoE maintenance pulse is a load on the same source.

## State and commands

A system profile may contain one `management` model. Runtime state is separate
from the authored model, under `input.runtimeStates[boardId].management`. Commands
are ordered arrays under `input.runtimeCommands[boardId].management`, or the same
field in a timeline event:

```js
const options = {
  durationSeconds: 1,
  stepSeconds: 0.01,
  events: [{
    timeSeconds: 0.05,
    runtimeCommands: {
      pd: {management: [
        {type: 'request', offerId: 'fixed9', voltageV: 9, currentMa: 1000}
      ]}
    }
  }]
};
const result = runPowerTimeline(circuit, {
  ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true
}, options);
```

Timeline events consume commands once, insert model timer boundaries, and settle
zero-time changes such as a newly satisfied power-good dependency. State and
commands are strictly validated finite JSON. Unknown fields, undeclared offers,
invalid rail identities, backward clocks and dependency cycles are rejected.
Power off removes delivery; a subsequent power-on initializes the configured
startup policy at the current clock. Runs retain the common sample bound and
cancellation mechanism described in [scenario validation](power-scenarios-and-validation.md).

For a single operating point, `createPowerManagementState`,
`advancePowerManagement` and `resolvePowerManagement` are pure functions. Readout
does not advance time. Supplying a prior runtime state permits replay, but does
not authorize an unadvertised voltage or current contract.

## USB Power Delivery

The logical sequence follows the source capability, request, acceptance and
PS_RDY distinction described by the
[USB-IF Power Delivery workshop](https://www.usb.org/sites/default/files/D2T2-1%20-%20USB%20Power%20Delivery.pdf).

Supported behavior:

- Attached default 5 V with a declared default current. Explicit reattachment
  waits for the configured debounce delay.
- Fixed offers and adjustable offers with explicit voltage/current steps.
  Requests must satisfy the selected offer and cable limits.
- Automatic acceptance/ready transitions, or separate `accept`, `reject` and
  `ps-ready` commands. Old/default supply persists while a request is pending;
  the new voltage appears after ready.
- Request/transition timeout, `hard-reset`, recovery, `detach`, and an adjustable
  contract keep-alive timeout. `keep-alive` refreshes that timeout.
- Explicit `enter-epr`/`exit-epr` with declared port and cable capability for
  offers above 20 V. Unsupported combinations are refused.
- Delayed overcurrent fault based on actual solved source current.

Commands are `attach`, `detach`, `request`, `accept`, `reject`, `ps-ready`,
`hard-reset`, `enter-epr`, `exit-epr`, `keep-alive`, `fault` and `clear-fault`.
The source resistance and fault delay are explicit electrical assumptions.
Contract current is a budget with a delayed fault, not an invented physical
constant-current or foldback characteristic. The electrical solver uses the
accepted source voltage and original return terminal; it creates no second USB
source. Defaults are editable scenario assumptions, not conformance timings.

## Power over Ethernet

Detection, classification, inrush and maintain-power behavior are distinct stages
in TI's [TPS2373 documentation](https://www.ti.com/lit/ds/symlink/tps2373.pdf).
The generic fixture models those stages at an explicit rectified DC boundary.

`attach` starts detection. A configured resistance outside the model's
19–26.5 kΩ signature interval fails. After detection, `classify` may select a
declared allocation; otherwise `defaultClassId` applies. The class power,
nominal source voltage and source current limit determine the operating budget.
Only inrush and powered states energize the boundary. Inrush uses a configured
linear voltage envelope and an actual solver current clamp at `inrushCurrentMa`.
After inrush, exceeding the budget for the configured delay disconnects power.

Maintain-power can use actual load current, explicit `mps` commands, or an
automatic configured current pulse. The automatic pulse has an amplitude,
duration and period, contributes to solved source current and energy, and exports
its exact start/end boundaries. Insufficient maintenance eventually faults;
`clear-fault` retries only after the configured retry interval. `detach`, `fault`
and power-off remove supply. The default fixture's class names and allocation
values are configured examples, not a complete IEEE class or cable-loss table.

## PMIC sequencing and source priority

PMIC implementations can expose source selection, power-good and programmable
sequencing; see the [TPS65217 documentation](https://www.ti.com/lit/ds/symlink/tps65217.pdf).
The configured sequencer implements these behaviors over existing model paths
and converters. It does not supply power by itself.

`sourcePriority` is ordered. Each entry declares sensed positive/return contacts,
an acceptable voltage range and the input paths it controls. The first healthy
source wins. Source changes open all managed selector paths for
`breakBeforeMakeSeconds` and restart dependent rails. Undeclared/unwired supplies
cannot become usable through this selector. Brownout either restarts when power
returns or latches off until `clear-fault`, as configured.

Each rail names converters/input paths, dependencies, an enable delay and optional
soft-start duration. The software scales the configured DC output setpoint during
soft start. Optional power-good observes the actual solved voltage difference,
including a declared settle duration. Dependencies enable only after power-good;
loss of power-good removes dependent stages. `disable` shuts rails down in reverse
dependency order, then opens the selected source path. `enable`, `fault` and
`clear-fault` provide deterministic control and recovery. Every controlled ID and
sense contact must exist in the profile/board.

Stock SBC internal rail sequences require documented revision/register settings
and explicit modeled boundaries. A header profile cannot reveal hidden PMIC
rails, internal BOM consumption or solder-jumper state. The generic configured
fixture is available for that authored model without inventing physical pins.

## What measurements still establish

These are software policy and connected DC models. They execute the decisions
and their power consequences, including negotiated limits, inrush limiting,
source handover, dependent availability and maintenance demand. Real hardware is
needed to fit the selected assembly's source impedance, efficiency, timing,
quiescent current, thresholds and protection curves.

USB CC signaling, BMC packet waveforms, cable/e-marker operation, Ethernet pair
magnetics, compliance test waveforms, regulator switching/control-loop stability
and real PMIC register programming are outside these logical DC boundaries.
Protocol-state regression tests do not certify those physical interfaces. Use
the selected manufacturer revision and measurement comparison workflow before
treating a configured fixture as a hardware prediction.
