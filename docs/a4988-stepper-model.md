# A4988 stepper carrier model

The exact Pololu green #1182 carrier has a functional electrical model for wired
STEP/DIR control, full/half/quarter/eighth/sixteenth microstep selection, output
enable, reset, sleep/wake and current-limited averaged winding drives. Existing
saved circuits with an explicit older aggregate power profile keep that override;
new stock instances use the functional model.

The canonical sixteen header contacts and common-ground bond are unchanged. VREF
is a measurement via, not an invented seventeenth header pin. The model uses the
[Allegro A4988 datasheet](https://www.pololu.com/file/0J450/A4988.pdf) Table 1
resolution settings and Table 2 current percentages. Its 64 electrical positions
start at the 45° home position: both phase currents are 70.71% of ItripMax. DIR HIGH
advances the documented sequence; DIR LOW reverses it. ENABLE HIGH turns outputs
off while allowing the translator to keep stepping.

The [Pololu carrier documentation](https://www.pololu.com/product/1182) identifies
the 100kΩ/50kΩ/100kΩ MS pull-downs, floating RESET/STEP/DIR controls and post-2017
0.068Ω current-sense resistors. The model preserves those MS pull-downs and the
carrier SLEEP pull-up. Explicit unambiguous ENABLE/RESET/STEP/DIR levels are required
for predictable control; tying RESET to SLEEP supports the documented unused-reset
wiring. Sleep/reset/power loss return the translator home. A timeline inserts
the 1ms wake interval. STEP edges occur once per event, regardless of nonlinear
solver iterations. Pulses below 1µs or control setup/hold violations below 200ns
produce an unsupported-sequence diagnostic until reset; this is a model guard,
not a claim that the physical driver latches that software fault.

## Current and energy

The editable VREF/VDD trim fraction follows the actual logic supply:

```text
ItripMax = VDD × trimFraction / (8 × Rsense)
phase current target = Table2 fraction × ItripMax
```

This represents a configured potentiometer setting. The model cannot know the
actual knob position or fitted sense resistors. Its initial trim scenario gives
0.5A ItripMax at 3.3V VDD; that is neither a calibrated value nor a motor rating.
Requests beyond the 2A modeled electrical domain disable output prediction and
receive a range diagnostic. This is not a hardware protection guarantee.

Each phase drives its externally connected winding through a bounded current
limit and the actual VMOT voltage compliance. A winding with high resistance
receives less than the current target when the supply cannot support it. An open
winding cannot acquire unlimited voltage or delivered power. The opposite bridge
terminal returns through its configured half-bridge resistance; currents reverse
through the actual A/B header terminals as the translator advances.

The shared dependent-source capability also lets explicit current/power-profile
loads connect across a driven phase pair. It declares the energized polarity,
opposite winding return, compliance voltage and DAC current limit, conditional on
a real upstream VMOT/return path. It does not bond the output to VMOT or generate
an independent primary supply. Disabled, floating-enable or unpowered outputs
cannot power a profile load through that declaration.

The motor input draws the delivered terminal power, configured bridge path loss
and conversion loss, plus its own current:

```text
Pcoil = Σ(Vphase × Iphase)
Ppath = Σ(Iphase² × configured two-FET path resistance)
Pmotor = (Pcoil + Ppath) / configured efficiency + VMOT × ownMotorCurrent
```

VDD supplies a separate logic contribution and actual pull-up/down currents.
Supply current is therefore not silently replaced by the sum of winding currents.
For example, two approximately 353.55mA currents in 10Ω windings at the configured
0.5A full-step limit draw roughly 250mA from 12V in the default loss scenario.

The 0.64Ω path scenario uses twice the datasheet's typical 320mΩ transistor
resistance. The configured active/off own-current values use the datasheet's
8/5mA VDD and 4/2mA motor-rail ceilings at its stated conditions; they are not
measured typical carrier consumption. Sleep values and 90% conversion efficiency
are explicit scenario assumptions. The stock remains **partial** until current,
trim and loss data are explicitly configured. A configured junction temperature
can exercise the documented typical 165°C shutdown and 150°C recovery hysteresis;
no junction temperature is inferred from room temperature alone.

## Validation and scope

Tests exercise the independent DAC table/symmetry, all five resolutions, actual
coil currents and motor-source power, voltage compliance, open windings, missing
RESET/motor power, enable, direction reversal, sleep/wake deadlines, timing
violations, thermal controls and invalid parameters. Fixtures are analytical
references using explicitly configured resistive windings, not physical motor
measurements.

The model solves averaged fixed-position electrical operating points. It does
not infer rotor position, torque, missed steps, inductance/back-EMF dynamics,
current ripple, fast/mixed decay waveforms, minimum chopper on-time, avalanche,
LC spikes or actual short-circuit/thermal interruption. Those require additional
motor/driver parameters and suitable waveform/thermal characterization. Mechanical
motion and switching-waveform simulation are outside the application's DC solver
scope; a successful electrical scenario does not certify the physical motor system.
