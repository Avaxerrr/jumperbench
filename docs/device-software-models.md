# Configured device and carrier software models

These models calculate connected DC operating points and deterministic scenario states. They preserve each catalog entry's physical contacts, supply domains and saved-circuit identity. Device equations and editable inputs appear in the part Inspector. A complete configured calculation is a statement about the declared equations; component tolerances, ratings and measured performance remain separate evidence.

## Implemented inventory

| Exact entry | Implemented software behavior | Declared default scenario |
| --- | --- | --- |
| TI ULN2003AN PDIP-16 | Seven independent current-limited Darlington sinks, input current, OUT-to-COM clamp diodes; COM is a clamp return, not VCC | Input offset 1.3V + 2.7kΩ; gain 1000; collector 0.8V + 1Ω; clamp 1V + 2Ω |
| Vishay 4N35 DIP-6 | LED current controls isolated phototransistor base current; explicit external base bias/shunt and collector compliance | LED 1.2V + 10Ω; CTR 1; transistor gain 100; base 0.65V + 100Ω with 1GΩ leakage; collector 0.2V + 10Ω minimum |
| Infineon IRLZ44NPBF TO-220 | Gate overdrive, triode/saturation channel, body diode and gate leakage | Threshold 2V; beta 100/7 A/V²; body diode 0.8V + 0.02Ω; gate leakage resistance 1TΩ |
| Vishay BZX55C5V1-TAP | Forward diode and reverse avalanche with external current limiting | 5.1V at 5mA, 35Ω local slope; forward 0.7V + 1Ω |
| Vishay SMBJ5.0A-E3/52 | Forward diode and reverse avalanche upper-envelope scenario | 7.07V at 10mA through 9.2V at 65.2A; 5V stand-off is not its clamping voltage |
| Omron G5LE-1 DC5 | Floating coil resistance; isolated COM/NC/NO; pickup/release hysteresis; timed contact transfer | 63Ω coil; 3.75V pickup, 0.5V release; 0.1Ω contacts; 10ms operate, 5ms release |
| Adafruit USB–TTL cable #954 | Explicit host fixture or wired USB input; passive USB-to-red conductor; selected TX logic/hi-Z and its supply loading | Host disconnected; selected host 5V/0.2Ω, cable 0.1Ω, TX 3.3V/100Ω. Bridge own current stays unknown until explicitly configured |
| Adafruit PIR #189 | Configured motion stimulus; warm-up, single/retrigger hold, blocking; loaded 3.3V output charged to supply | Warm-up 60s, hold/block 2.5s; 100Ω output; configured 4.5V dropout threshold within nominal 5–12V supply domain. Own current stays unknown until configured |
| Generic Songle 5V relay carrier | Selected active-high/low driver, voltage-dependent coil/idle current, isolated SPDT and mechanical delay | Active HIGH; coil-on 70Ω, idle 2500Ω; contacts 0.1Ω; operate/release 10/5ms |
| Generic L298N carrier | Two bridge truth tables, wired enable override or configured jumper, both brake states, input-side own/load current | 36mA own draw from selected supply; 1.4V bridge offset plus 1.5Ω per driven leg; input HIGH≥2.3V, LOW≤1.5V |

The generic relay and L298 records represent configured carriers. Their presets do not establish an arbitrary vendor board's exact schematic, regulator jumper, LED or driver consumption. The L298's legacy 5V fallback is an explicit carrier scenario; separately powered VSS/regulator variants need their own profile and exact schematic. The former wiring-only records above now contain executable electrical or timed behavior; no contact numbering was replaced by a generic family pinout.

## Equations and timing

Piecewise diode branches use `I = max(0, (V - Voffset)/R)` and a finite numerical off resistance. ULN collectors are limited by configured input current times gain. Clamp current returns to COM independently of the sink; diode dissipation and input/collector losses are reported.

The optocoupler keeps LED and transistor circuits in separate galvanic islands. Its optical base injection is `ILED × CTR / beta`; the base-emitter network and external shunt determine available collector current. The collector branch is constrained by its saturation voltage and configured resistance. CTR=1 is a selected transfer condition, not a universal value over temperature, LED current and collector voltage. Base injection transfers a small fraction of LED-side energy; it is not declared a primary power source.

For the MOSFET, `overdrive = max(0, VGS - Vth)` and `I = beta × (overdrive × abs(VDS) - abs(VDS)²/2)` in the triode region and `I = beta × overdrive²/2` beyond the region boundary. This gives the configured square-law triode/saturation approximation. Gate threshold alone never means a fully-on switch. The beta default approximates low drain-voltage conduction at 4V gate drive; it is not a fitted measured transfer curve or a safe-operating-area guarantee.

Avalanche uses `Voffset = Vtest - Itest × Rdynamic`. The Zener's 35Ω is a maximum small-signal impedance at the test current, used here as an editable scenario slope; it is not a full I–V curve. The TVS line joins two upper-bound table points and therefore represents a declared envelope rather than one unit's measured curve. TVS avalanche always carries an applicability warning: its pulse-power rating is not a continuous DC allowance.

Timeline states advance once per elapsed interval, with explicit boundaries for warm-up, hold, blocking and mechanical delays. Changes at an event are observed at zero elapsed time before the next interval. Source energy is integrated only over elapsed time. Standalone DC solves settle contact position and configured motion immediately; use a timeline to inspect timing.

PIR and UART output high-side currents are drawn from their actual input supplies. Positive L298 output current is charged to its selected input rail. This prevents hidden secondary sources from creating load power. Reverse-driven UART/PIR/L298 outputs are flagged as unsupported rather than being reported as a verified regenerative charging path. Exact converter, charging and source handover models are documented separately in [power management](power-management-models.md) and [charging/protection](charging-and-protection-models.md).

## Evidence and limits

Primary references checked for identity, terminal function and model anchor points:

- [TI ULN200x datasheet](https://www.ti.com/lit/ds/symlink/uln2003a.pdf): 2.7kΩ inputs, clamp topology, sink characteristics and separate simultaneous-channel thermal limits. The configured saturation/gain/clamp fit remains an approximation.
- [Vishay 4N35 datasheet](https://www.vishay.com/docs/81181/4n35.pdf): LED characteristics, CTR at its specified test point, accessible base and isolation topology. Base-network defaults are configured assumptions.
- [Infineon IRLZ44N datasheet](https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf): exact G/D/S assignment and tab, 55V drain and ±16V gate domains, threshold versus specified RDS(on) conditions.
- [Vishay BZX55 datasheet](https://www.vishay.com/docs/85604/bzx55.pdf): 4.8–5.4V at 5mA for C5V1, maximum local impedance and conditional power rating.
- [Vishay SMBJ datasheet](https://www.vishay.com/docs/88392/smbj.pdf): 5V stand-off, 6.40–7.07V breakdown at 10mA, 9.2V maximum clamp at the specified 65.2A pulse. No 600W continuous capability is inferred.
- [Omron G5LE datasheet](https://omronfs.omron.com/en_US/ecb/products/pdf/en-g5le.pdf): 5V/63Ω coil, pickup/release bounds, contact arrangement/resistance and maximum operate/release times. Defaults use these timing limits as deterministic scenario values; a real unit's motion/bounce differs.
- [Adafruit #954](https://www.adafruit.com/product/954): red 5V lead, 3.3V UART, direction/color mapping and absent DTR/RTS. The cable's actual bridge revision and own current are not inferred.
- [Adafruit PIR connection guide](https://learn.adafruit.com/pir-passive-infrared-proximity-motion-sensor/connecting-to-a-pir) and [#189](https://www.adafruit.com/product/189): stock supply/output domains, warm-up and adjustable timing context. Timing/current/dropout/output resistance presets are declared scenarios.
- [ST L298 datasheet](https://www.st.com/resource/en/datasheet/l298.pdf): enable/truth table, logic thresholds, separate supplies and load-dependent saturation/current characteristics. The generic carrier's 36mA combined-input allocation and simple drop/resistance model are configured assumptions, not a complete IC supply table.

The remaining physical work is to obtain matching board/revision measurements or vendor data for own-current modes, transfer curves across voltage/temperature/load, output impedance, coil pickup/release distributions, contact bounce, dropout, thermal conditions and protection transients. Those measurements can replace configured defaults without changing the physical contacts. Real USB enumeration, firmware flashing, optical isolation certification, motor torque/flight behavior, switching edges, magnetic inductance and destructive surge/thermal testing are not proven by these DC/scenario calculations.

## Validation

`remainingDeviceSoftwareModels.test.ts` compares independent closed-form terminal currents, source-energy integrals, electrical isolation, serialized contact identity, input/enable sweeps, avalanche limits, optical base shunting and actual timed state boundaries. `l298SourcePowerConservation.test.ts` checks motor-source current and terminal-watt balance across voltage/load/direction cases. Existing catalog regression suites retain complete physical terminal tables, aliases, voltage domains and non-MCU/hardware boundaries.

## Pololu DRV8833 and Adafruit TB6612 loaded carriers

The exact [Pololu #2130 carrier](https://www.pololu.com/product/2130) and [Adafruit #2448 carrier](https://learn.adafruit.com/adafruit-tb6612-h-bridge-dc-stepper-motor-driver-breakout/pinouts) now have loaded functional models in `motorBridgeModels.ts`. Their old supply-only profiles are replaced only in the stock defaults. An explicit saved/custom profile retains precedence; choose **Electrical power profile → Profile behavior → Use component default → Apply** to use the new component model on that instance.

In DC mode, high outputs connect to their actual motor supply through configured high-side resistance; low outputs connect through low-side resistance. Current is therefore conserved by the circuit equations without a secondary power source. Both channels support direction, brake and coast. DRV8833 uses its VIN-to-VMM protected input path, stock grounded sense links, pulled-up sleep input, 1ms configured wake boundary and open-drain injected fault output. TB6612 keeps VCC and VM independent, models the carrier's 10kΩ STBY pull-up and responds to each physical PWM input. An injected overcurrent/thermal state disables the bridge; it is a scenario input, not an inferred hardware protection certification.

The [TI DRV8833 table](https://www.ti.com/lit/ds/symlink/drv8833.pdf) anchors 1.7mA operating/1.6µA sleep scenarios at its stated conditions, 2V/0.7V control bounds, separate sleep bounds and 0.20Ω/0.16Ω typical output FET resistances at 5V/25°C. The configured sleep pull-up is 47kΩ; this is a declared value rather than an independently measured carrier resistor. [Toshiba's TB6612 datasheet](https://cdn-shop.adafruit.com/datasheets/TB6612FNG_datasheet_en_20121101.pdf) anchors the truth table, VCC-relative input bounds, 200kΩ input pull-downs, 1.1mA active logic scenario and 0.5Ω total typical bridge drop at 1A/5V. The [Adafruit Eagle schematic](https://raw.githubusercontent.com/adafruit/Adafruit-TB6612-Motor-Driver-Breakout-PCB/master/Adafruit%20TB6612.sch) confirms STBY R1=10kΩ, separate VCC/VM, reverse-protection FET and the physical header/terminal aliases. The effective DC bridge resistance remains editable rather than a full voltage/temperature surface.

Missing carrier overhead, and TB6612 motor-rail idle draw, stay explicitly unknown. `currentData: configured` plus entered overhead/idle values selects a complete declared DC scenario. No unknown current is silently changed into a characterized zero.

Optional averaged mode sets a filtered DC output equivalent `Vset = duty × VM`, with motor-input current `duty × Ioutput` and explicit output-resistance loss. This assumption suits a declared filtered/continuous-current equivalent; it does not compute resistive PWM RMS heating, switching loss or magnetic recirculation. Use physical input/PWM changes in a timeline for exact modeled DC interval energy. The regression suite checks both the filtered equivalent and a separate physically stepped resistive PWM case so those power interpretations cannot be interchanged.

`loadedMotorCarrierModels.test.ts` includes both channels/directions over supply/load sweeps, simultaneous channel sums, loaded output watt balance, duty endpoints, exact wake/PWM event energy, sleep/standby, unknown overhead, malformed inputs and open-drain fault loading. No physical torque, inductance or flight behavior is inferred from a resistor or winding-resistance load.

## Profile loads on controlled outputs and returns

Functional components register semantic live output/return capabilities separately from copper bonds. A constant-current or constant-power load can therefore use an enabled DRV8833, TB6612, L298, ULN2003, MOSFET or optocoupler path without inventing a primary energy source or treating an open output as a permanent supply connection. H-bridge sources advertise both the common-ground and opposing-low-output reference; the physical voltage/drop/current equations still determine the operating point. DRV8833's protected VMM pass-through retains its VIN dependency.

The optocoupler's live return joins only C/E. It never joins the isolated LED and transistor islands. ULN inputs and MOSFET gate overdrive enable their own sink paths. Bidirectional Zener/TVS devices advertise a potential series return so a current-limited load can establish its forward/avalanche bias; the nonlinear threshold and load-compliance equations determine actual current. A below-threshold or nonconvergent operating point must not be interpreted as valid delivered load power. Regression tests explicitly check those failure/zero-demand cases.

An explicit saved power-profile override suppresses these functional default capabilities, consistently with its replacement electrical model. Returning the instance to its component default restores them. Nominal planning can remain provisional for state-dependent paths; actual connected calculations use the selected live operating state.
