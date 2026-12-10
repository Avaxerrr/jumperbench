# Electrical power profiles

Power profiles describe a component's electrical load or conversion behavior at its
declared supply terminals. The same serializable profile can be attached to a stock
board or a custom board. A pinout identifies contacts; it does not establish the
current that the hardware consumes.

These models support **DC calculations, planning and configured timed scenarios**.
Optional models provide startup envelopes, battery SOC, first-order thermal response
and analytical continuous-conduction buck ripple estimates. Optional [behavior
programs](behavior-programs.md) execute GPIO logic and mode/device commands in timed
scenarios. These models do not emulate compiled CPU/radio firmware, reproduce sensor packets, solve switching waveforms
or establish uncharacterized hardware limits. See the
[scenario and measurement workflow](power-scenarios-and-validation.md).
Hardware accuracy depends on the profile data and its stated operating conditions.

## Editor workflow

Expand **Electrical power profile** when defining a custom board or inspecting an
existing part. Choose the behavior, supply and return contacts, valid voltage range,
operating mode and model parameters. Supply evidence and conditions when available.
Use **Apply power profile** on an existing part to save the change. The editor
validates the same contract used by circuit JSON; changing a stock part creates a
configured project override rather than editing the manufacturer's catalog record.

## Choosing a profile

| Profile | Meaning |
| --- | --- |
| Reference | No consumption model is supplied. Current is unspecified, rather than a known zero. |
| Load | A selected operating mode supplies one or more load models, each with its own supply and return contacts. |
| Converter | A regulated output is supplied from an input, with configured conversion efficiency and additional quiescent current. |
| System | Own operating-mode loads, converter stages, internal connections and GPIO supplied from an actual logic rail are composed without duplicate power. |
| Battery | A declared SOC/OCV curve, capacity, resistance and current bounds define a stateful source for timed scenarios. |

Supported load models are constant current, resistance and constant power. Constant
current means a specified current within the valid voltage range; resistance means
`I = V / R`; constant power means `I = P / V`. A single value is an assumption about
one operating condition, not a complete characterization of a board.

An explicit load, converter or reference profile replaces that board's previous
internal electrical model. Declared passive copper bonds remain, but the profile
does not silently keep a legacy MCU's virtual USB supply, generated regulated rails
or GPIO drive model. This prevents adding a black-box load on top of a second hidden
model. Wire a visible supply and return to the profile's actual input contacts. A
load profile alone does not generate a regulator output; use the converter profile
or model the internal circuit explicitly when that output is required.

A system profile is the composable option: it explicitly supplies the board's
logic/GPIO and regulated output rails alongside its own loads. Unknown own demand
can remain unknown while those paths function. Legacy MCU supply paths now conserve
input/output power under their simplified regulator assumptions and show
**DC estimated**; missing assembly consumption still makes the result incomplete.

A mode can represent idle, sleep or another operating state. Selecting a mode
changes its configured load. That selection is a scenario input; an attached GPIO
wire does not execute firmware or automatically change the mode. Select the mode
explicitly unless a separately implemented behavioral model supplies that action.
Every mode must declare the same load IDs and the same supply/return contact for
each ID; array ordering may differ. The model, voltage conditions and ratings may
change between modes. Represent an off input with an explicit zero-current or
zero-power model rather than removing its port from one mode.

USB/barrel cable terminals represent a bundled positive and return conductor. A
visible source with such an output can supply a compatible profile input through
the bundled cable. For a USB source fixture without a separate ground terminal,
the solver supplies an internal return node; the saved board pinout is not changed.

Each supply load identifies both its positive contact and its return. An external
wire to the positive pin alone does not establish a powered load. Supply and return
paths must follow the actual circuit, including switches and declared internal
bonds. Same-looking terminal labels do not connect separate rails. Multi-supply
parts must declare each independent input to avoid charging a whole-board estimate
to every reached terminal.

## Evidence and applicability

The profile stores its version, evidence basis, source and operating conditions.
Identify the exact manufacturer assembly/revision and the voltage, temperature,
mode and test setup that the data applies to. User-entered values remain configured
assumptions; a source URL alone does not turn them into independently verified data.

A chip, module and development board can have different consumption. The additional
regulator, indicators and USB interface on a development board matter. Espressif's
[module-current measurement guide](https://docs.espressif.com/projects/esp-idf/en/v5.3.5/esp32s3/api-guides/current-consumption-measurement-modules.html)
explicitly distinguishes the module from the development-board circuitry and
describes the difficulty of measuring current over sleep/active transitions.

Use declared operating ranges. A load's steady-state model is not a prediction of
its behavior during undervoltage, overvoltage, reverse polarity, brownout or damage.
The app must identify unsupported conditions rather than extrapolate a trustworthy
hardware result from them. Known zero consumption requires explicit supporting
model data; missing current data is not zero.

## Serializable example

This user-configured example declares a 5V black-box input, with 25mA typical and
60mA peak in the selected `run` scenario. Those values are illustrative and are not
ratings for any catalog product.

```json
{
  "id": "custom",
  "name": "Configured black-box load",
  "kind": "module",
  "pins": {
    "left": [
      { "id": "VCC", "role": "power_vcc" },
      { "id": "GND", "role": "gnd" }
    ]
  },
  "powerProfile": {
    "version": 1,
    "kind": "load",
    "selectedMode": "run",
    "evidence": {
      "basis": "configured",
      "conditions": "Illustrative 5V steady-state scenario"
    },
    "modes": [{
      "id": "run",
      "loads": [{
        "id": "main",
        "pinId": "VCC",
        "returnPinId": "GND",
        "nominalVoltageV": 5,
        "minVoltageV": 4.5,
        "maxVoltageV": 5.5,
        "model": {
          "type": "constant-current",
          "typicalMa": 25,
          "peakMa": 60
        }
      }]
    }]
  }
}
```

Connect a visible source to `custom.VCC` and its return to `custom.GND`. Profile
contacts use canonical local pin IDs; aliases are not silently substituted in the
stored profile. Invalid or unused contacts, duplicate load IDs/supply declarations,
invalid selected modes, non-finite values and reversed ranges are rejected. The
peak rating cannot be smaller than typical, and documented/measured evidence needs
a source. JSON export/import and My Library preserve the profile and selected mode.

The implemented numerical domain requires profile resistance of at least 0.0001Ω
and converter output resistance of at least 0.001Ω. Smaller values are rejected,
not silently clamped to a different model. These numerical bounds do not establish
real-world contact resistance, wire impedance, ideal-source behavior or hardware
current capacity.
Shared PSU and battery sources can configure `props.internalResistanceOhms` from
0.001Ω to 1,000,000Ω. Invalid values are rejected before state is saved. Source
resistance is a model parameter, not an automatically measured cable/PCB impedance.

## Converter accounting

Converter output demand and upstream source demand are different currents. The
steady-state conversion model uses:

```
Pout = Vout × Iout
Pin = Pout / efficiency + Vin × additional_quiescent_current
Iin = Pin / Vin
```

For example, a 3.3V/100mA output load uses 0.33W. At 5V input and 90% conversion
efficiency with zero additional quiescent current, the converter input demand is
about 73.3mA and 0.3667W. An additional 1mA input quiescent draw raises input power
by 0.005W. The upstream current must not be added to the downstream current and
presented as a circuit-wide mA total.

The efficiency parameter represents the conversion path **excluding** the separately
entered quiescent-current term. If a measured overall efficiency already includes
that current at the relevant operating point, set the additional quiescent current
to zero to avoid counting it twice. A single constant efficiency is an assumption;
it is not an efficiency curve over all voltages, loads or temperatures.

The output voltage/current limit and input voltage range are separate constraints.
A regulator or driver output is not a new independent energy source. Its output
power is charged through the input conversion path; it is not counted again as an
additional system input. Conversely, currents on genuinely independent sources
remain separate even when they share a return.

A converter's declared output current limit produces an applicability/overload
diagnostic; it does not invent hardware foldback, shutdown or thermal behavior.
The configurable bench-PSU fixture separately implements its documented channel-trip
behavior, including bundled USB/barrel loads. That fixture behavior is not a model
of every laboratory supply's current-limit characteristic.

TI's [converter application report](https://www.ti.com/lit/an/snva731/snva731.pdf)
explains the power-balance relationship and distinguishes converter input, output
and switching-device current limits. Those limits are not interchangeable.

## Model boundaries and aggregation

Treat a board as either an aggregate black-box load or as its modeled internal
circuit. Adding the full aggregate consumption on top of the same internal loads
would count them twice. External loads supplied by a board's output rail still
belong to the circuit and must be accounted for through the supply path.

Keep three different results distinct:

- Configured scenario demand and its evidence/conditions.
- Calculated DC operating-point voltages, branch currents and source powers.
- Hardware limits and the conditions under which they apply.

Unknown or unsupported loads make a total incomplete. A circuit that includes a
reference-only board is not established to consume only the known modeled subtotal.
Numbers should be interpreted with the displayed coverage, validity and assumptions.
Display current per rail and power per source; combining currents at different
voltages can conceal conversion losses and double-count a downstream load.

The legacy programmatic `totalTypicalMa`/`totalPeakMa` fields remain for existing
consumers. They are a nameplate inventory of declared/fallback part draw, including
disconnected parts, and can combine unlike voltage domains. They are not source
current, source power or a physically complete circuit budget. The topology-aware
source/rail accounting and its completeness information are the appropriate results
for interpreting a connected project.

The `accounting` object on the budget report exposes nominal `sources`, per-port
`loads`, `unknownLoads`, `issues`, `typicalInputMw`, `peakInputMw` and `complete`.
Source rows include primary inputs and dependent converter outputs. Sum only the
primary-input power for a system input subtotal; converter outputs are already
charged upstream. Load/source evidence, selected mode, supply/return IDs and wire
references remain available for inspection. A missing source current limit remains
unspecified; battery chemistry or appearance does not establish its current rating.

Nominal planning uses source voltages and declared operating assumptions. A finite
resistive feed can change the actual load voltage, so the accounting flags that
approximation; use the live DC result to inspect the voltage drop. Legacy virtual
rails without a conversion profile retain an explicit incomplete conversion status.

Planning coverage and live DC coverage are distinct. An ordinary resistor can work
in live DC simulation while lacking a rating-based planning declaration. The report
states that distinction; it does not imply that a resistor needs a separate custom
profile to function in the DC engine. The source-to-converter reference example uses
an explicit resistance profile so its nominal planning scenario is fully declared.

Live `sourcePower` contains signed primary-source terminal power. The displayed
`totalInputPowerMw` is gross positive delivered terminal power, not a net charge or
battery state-of-charge calculation. Source absorption is retained separately by
the signed per-source readings. A nonconvergent operating point or a profile-range,
overload or backfeed diagnostic invalidates the applicable live result; inspect the
diagnostics instead of interpreting a numeric subtotal as verified behavior.
The universal live `powerValidity` also covers supplied reference-only and
planning-only components. Legacy MCU paths with known declared baseline consumption
conserve idealized rail/GPIO power and are labeled estimated. An unknown baseline
or supplied unmodeled component invalidates a complete watt result. Do not infer
reliable zero input watts from a partial solve.

## Board-specific input paths

System profiles may declare `inputPaths`: one-way piecewise-linear paths with
`id`, `fromPinId`, `toPinId`, `forwardVoltageV` and `resistanceOhms`. An optional
`enableBelow: {pinId, returnPinId, voltageV}` describes a nominal supply-selector
threshold. These paths are not copper bonds. Real reverse leakage, switching
timing, comparator hysteresis, tolerance and surge behavior require characterized
data and are not inferred. Raw USB VBUS ties use bidirectional `connections`.

An optional `usbSource` supplies an explicit host fixture through its declared
`pinId`, `returnPinId`, `voltageV` and `resistanceOhms`; `maxCurrentMa` is optional.
A wired USB cable replaces the fixture. A wired barrel input or an external rail
feed, including a disabled supply or open switch in its intended feed, suppresses
the automatic fixture. The user may explicitly select the host USB fixture when
no physical USB cable is attached. It is not a voltage source inside the hardware.

`exclusiveInputs` groups equivalent contacts into manufacturer-declared mutually
exclusive supply methods. Multiple externally fed groups produce a diagnostic;
power reached through the board's own internal paths does not count twice.

Converter `output.maxCurrentMa` may be omitted when the available current is
unknown. Missing capacity is not an unlimited rating. A linear converter may opt
into `dropoutBehavior: "track-input"`: below regulation its output setpoint follows
`max(0, min(Vset, Vin − dropoutV))`, with an applicability warning. This is a bounded
DC approximation, not a measured dropout curve. The default remains outside-range
operation. `allowExternalSupply: true` permits documented alternate supply to an
inactive converter's output, for example an approved external 3V3 board input.
Active reverse-current operation still produces a backfeed diagnostic.

Multiple distinctly named loads may share supply and return contacts. This allows
documented chip demand alongside unknown carrier overhead without double counting
or pretending that an unspecified LED, bridge or regulator consumes zero current.

See the [Espressif](espressif-board-power.md), [MCU/SBC](mcu-sbc-board-power.md) and
[peripheral](peripheral-power-models.md) inventories for exact assembly scope.

## Validation scope

Automated reference circuits compare model behavior with independent electrical
relationships. Resistance cases use Ohm's law; constant-current and constant-power
cases use the actual terminal voltage, including modeled wire/source resistance.
Converter cases compare input/output power and the separate quiescent term.
Switch, disconnected-return, independent-supply and mode cases check topology and
scenario changes. Serialization tests check that save/reload retains the profile
and terminal identities.

The runnable [configured DC reference bench](../examples/power-profile-bench.json)
connects a 12V source to a 5V converter, a selectable idle/active board load and a
switched 100Ω resistance profile. Change the mode and switch to compare planning
scenarios with live results. Its source resistance, converter efficiency and
quiescent current are explicit synthetic parameters, not measured ratings for a
manufacturer product.

Independent [reference cases](../packages/core/src/__tests__/powerProfileReference.test.ts)
cover complete supply returns, mode changes, GPIO-fed and resistor-fed loads,
separate input rails, battery-limit provenance and converter power balance.
Additional [closed-form sweeps](../packages/core/src/__tests__/powerProfileSweeps.test.ts)
compare operating-point solutions over voltage, source resistance and load models.
The [source-boundary regressions](../packages/core/src/__tests__/powerProfileBoundary.test.ts)
cover disabled/unpowered converter backfeed, unsupported legacy power boundaries,
bundled cable supplies and channel trips, stiff-source copper/contact shorts and
signed source absorption. Adding a disconnected profile must not suppress detection
of a separate copper short, and a supported high-current load is not automatically
classified as a short merely because it exceeds an arbitrary current threshold.

Passing these tests demonstrates agreement with the supported software models at
the tested operating points. It does **not** demonstrate measurement of every
catalog board, reproduce every hardware state, establish universal percentage
accuracy, or certify physical hardware. Numerical agreement and component-model
fidelity are separate questions.

For external numerical comparison, ngspice provides DC operating-point and other
analysis facilities described in its [official documentation](https://ngspice.sourceforge.io/docs.html).
An analytical test in this repository is not a claim that a separate SPICE run or
physical bench measurement was performed. When either is performed, record the
exact circuit, source/model revisions, conditions, measured quantities, tolerances
and limitations with the evidence.
