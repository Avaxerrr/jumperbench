# PCA9685 output models

The bare NXP PCA9685PW and Adafruit #815 rev C share a functional output model
with their original, separate physical pin maps. Their controls are explicit
component properties; an I2C connection alone does not write register values.

The [NXP Rev.4 datasheet](https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf)
defines 16 outputs, 12-bit duty/phase, a shared frequency, active-low OE,
totem-pole/open-drain selection, inversion and OE-disabled output states.
Per-pin guidance is 10 mA sourcing and 25 mA sinking, subject to the stated
voltage/temperature conditions and package limits. These are diagnostics rather
than an invented current clamp. Configured driver resistance is an editable
approximation, not a fitted output-current curve.

The carrier includes documented 220 Ω output resistors, 10 kΩ bus pullups and OE
pulldown. VCC powers the logic/output drivers; V+ is a separate servo distribution
rail. See the [Adafruit pin guide](https://learn.adafruit.com/16-channel-pwm-servo-driver/pinouts)
and [rev C schematic](https://github.com/adafruit/Adafruit-16-Channel-PWM-Servo-Driver-PCB/blob/master/Adafruit%20PCA9685%20rev%20C.sch).
The known green power LED/470 Ω path and reverse-polarity MOSFET path are modeled
with explicitly configured LED voltage and MOSFET resistance/threshold. Residual
assembly consumption remains unknown until `assemblyOverheadMa` is entered;
an explicit zero means the user has chosen a zero residual assumption. External
servos remain separate circuit loads.
The Q1 path can supply explicit load profiles from VIN to V+. Once its configured
source/gate condition turns the channel on, it can also backfeed VIN from V+;
reverse-polarity protection does not imply an ideal reverse-current blocker.
Negative VIN and insufficient gate drive do not advertise a fictitious supply.

## Configure the channels

Select a board and edit its component settings:

- `channel0Duty` through `channel15Duty`: HIGH fraction from 0 to 1, rounded to
  1/4096 increments. A duty of 0 is LOW; 1 is HIGH before inversion.
- `channelNPhase`: start fraction of the shared cycle, also rounded to 1/4096.
- `channelNState`: `pwm`, `full-on` or `full-off` override.
- `pwmFrequencyHz`: one configured frequency for all channels, 24–1526 Hz.
- `outputDriver`: `totem-pole` or `open-drain`; `outputInverted` reverses the
  enabled output pulse and preserves its edge positions.
- `disabledOutput`: OE HIGH produces `low`, `high` or `high-z`. `high` becomes
  high impedance for open-drain mode, matching OUTNE01 behavior.

OE must have an actual LOW input for normal operation. The bare chip's floating
OE leaves outputs high impedance and produces a diagnostic. The carrier's
physical pulldown supplies its default LOW. An input between the declared
0.3×VCC and 0.7×VCC thresholds is not guessed to be a valid logic level.
Drivers require a real closed VCC/return path within 2.3–5.5 V. Servo power alone
cannot enable a PWM driver or energize VCC.

`oscillatorSleep` selects a declared standby-current scenario and pauses the
timed clock. Runtime outputs hold their previous logic levels; an initially
sleeping model starts LOW. `standbyCurrentMa` defaults to 0.0022 mA and active
`logicCurrentMa` to 6 mA, selected unloaded datasheet scenarios rather than a
complete frequency/content-dependent current surface. Waking resumes the
configured phase. This control abstraction does not emulate MODE1 byte writes,
the physical oscillator startup waveform or ACK/restart transactions.

## Mean voltage and timed pulses

`pwmModel: "mean"` is the default for static inspection. DC endpoints use actual
resistive VCC/output or output/ground paths. Fractional totem-pole duty uses a
dependent mean-voltage source and charges its delivered output current to VCC.
Open-drain fractional duty uses an averaged sink conductance. Both are declared
approximations. The model emits a diagnostic rather than claiming that
**mean voltage × mean current equals true PWM load power or RMS heating**.
It does not report a fictitious dissipative voltage-drop loss for that difference.

Set `pwmModel: "timed"` and run a scenario for pulse source energy. The runtime
inserts each configured rising/falling edge even when the requested sample
interval is coarse. At every edge the solver uses the actual HIGH/LOW/high-Z
resistive circuit, drawing energy from the original VCC supply. For a static
resistive load, integrating those operating points recovers its configured
quasi-static PWM source energy independently of sample interval. The test suite
checks this against an independently calculated 50 Hz, 25% duty reference.
Positive outputs advertise a dependent supply only while actually sourcing;
this lets explicit load profiles consume their connected power without turning
LOW, open-drain or high-impedance outputs into fictitious VCC copper bonds.

Property events and behavior-program property instructions can change duty,
phase, frequency, driver mode and sleep during a run. For example:

```json
[
  {"timeSeconds":0,"componentProps":{"pwm":{"pwmModel":"timed","channel0Duty":0.25}}},
  {"timeSeconds":0.1,"componentProps":{"pwm":{"channel0Duty":0.75}}},
  {"timeSeconds":0.2,"componentProps":{"pwm":{"channel0State":"full-off"}}}
]
```

Timelines remain bounded to 2000 operating points and support cancellation.
Use a shorter duration for high frequencies or many different channel phases.
These are successive DC pulse levels: finite edge slopes, capacitive current,
inductive recirculation, oscillator tolerances, transistor thermal dynamics,
servo pulse decoding and mechanical movement need a separately characterized
physical/dynamic model. Actual hardware establishes the selected assembly's
parameters and physical interface behavior.
