# Starter-kit ICs and LED displays

Choose the package that matches the marking on the part. The catalog links to the manufacturer drawing for each entry. Diagram symbols are wiring guides. The 3D boxes for Kingbright parts use nominal body dimensions, excluding leads. IC body dimensions are estimates. Check tolerances and the actual lead layout before making a board or enclosure.

## Texas Instruments ICs

View a PDIP from above with the notch up. Pin 1 is at the upper left. Count down the left edge and up the right. The power model estimates package supply current under the listed conditions. It excludes signal behavior, output loads, timing and switching. Treat estimates at other supply voltages as approximate.

| Catalog part and datasheet | Supply | Unloaded package current used for planning |
| --- | --- | --- |
| [NE555P](https://www.ti.com/lit/ds/symlink/ne555.pdf) | 4.5–16 V | 3 mA typical, 6 mA upper value at 5 V with output low |
| [TLC555CP](https://www.ti.com/lit/ds/symlink/tlc555.pdf) | 2–15 V | 0.18 / 0.35 mA at 5 V, 25 °C |
| [LM358P](https://www.ti.com/lit/ds/symlink/lm358.pdf) | 3–30 V | 0.7 / 1.2 mA total at 5 V with both outputs at 2.5 V. The model grounds V− for a single supply. |
| [LM393P](https://www.ti.com/lit/ds/symlink/lm393.pdf) | 2–30 V | 0.45 / 1 mA at 5 V, 25 °C. Budget external pull-ups separately for the open-collector outputs. |
| [LM386N-1](https://www.ti.com/lit/ds/symlink/lm386.pdf) | 4–12 V | 4 / 8 mA at 6 V with zero input |
| [L293DNE](https://www.ti.com/lit/ds/symlink/l293.pdf) | VCC1 4.5–7 V, VCC2 from VCC1 to 36 V | Both demands remain unknown. Check VCC2 ≥ VCC1 separately. Connect ground pins 4, 5, 12 and 13. |

The 2–6 V logic packages use a conservative 20 µA static estimate per chip, based on the 6 V limit through 85 °C with inputs at the rails and outputs unloaded. The solver does not evaluate logic states. Check each pinout, especially the NOR gate whose first pin is an output.

| Gate | TI PDIP-14 package |
| --- | --- |
| NAND | [SN74HC00N](https://www.ti.com/lit/ds/symlink/sn74hc00.pdf) |
| NOR | [SN74HC02N](https://www.ti.com/lit/ds/symlink/sn74hc02.pdf) |
| Inverter | [SN74HC04N](https://www.ti.com/lit/ds/symlink/sn74hc04.pdf) |
| AND | [SN74HC08N](https://www.ti.com/lit/ds/symlink/sn74hc08.pdf) |
| OR | [SN74HC32N](https://www.ti.com/lit/ds/symlink/sn74hc32.pdf) |
| XOR | [SN74HC86N](https://www.ti.com/lit/ds/symlink/sn74hc86.pdf) |

## Fixed linear regulators in Power

Face the marked side toward you with the leads down. The order from left to right is IN, GND, OUT. The metal tab connects to ground. See the [TI NDE package diagram](https://www.ti.com/lit/ds/symlink/lm340.pdf#page=3).

| Catalog part | Modeled input range | Nominal DC output |
| --- | --- | --- |
| [LM7805](https://www.ti.com/lit/ds/symlink/lm340.pdf#page=6) | 7.5–20 V | 5 V |
| [LM7812](https://www.ti.com/lit/ds/symlink/lm340.pdf#page=7) | 14.6–27 V | 12 V |

The DC estimate uses a 1 A planning cap, 8.5 mA quiescent current and 2 V typical dropout at 1 A. It approximates series resistance with the 8 mΩ small-signal value. The input ranges come from TI's output regulation test conditions. Available current depends on dissipation and cooling. Check the thermal design, bypass capacitors and startup separately. The model omits temperature, protection and transient behavior.

## Kingbright bare LED displays

Read the display upright from the front. Use a current limiter per segment. The drawing shows the segment positions. The solver estimates steady DC current using a 15 Ω slope anchored at 1.9 V typical at 10 mA. It flags per-segment current above 30 mA. Check the manufacturer's temperature derating, digit driver current and multiplex duty limits separately. Scanning and brightness are outside the model.

| Package | Wiring |
| --- | --- |
| [SC56-11EWA](https://www.kingbrightusa.com/images/catalog/SPEC/SC56-11EWA.pdf) common cathode or [SA56-11EWA](https://www.kingbrightusa.com/images/catalog/SPEC/SA56-11EWA.pdf) common anode | Single digit. Pins 3 and 8 share the common electrode. |
| [CC56-12EWA](https://www.kingbrightusa.com/images/catalog/spec/CC56-12EWA.pdf) common cathode or [CA56-12EWA](https://www.kingbrightusa.com/images/catalog/spec/CA56-12EWA.pdf) common anode | Four digits share A–G and DP. Digit selects 1–4 from the left are pins 12, 9, 8 and 6. |
| [DC10EWA](https://www.kingbrightusa.com/images/catalog/SPEC/DC10EWA.pdf) | Ten independent bars. Anodes 1–10 pair with cathodes 20–11 respectively. |
