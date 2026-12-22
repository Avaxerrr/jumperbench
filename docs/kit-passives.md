# DIP switches, mini speaker and quartz crystal

These are configurable, generic parts. The linked examples illustrate their
defaults. The 3D bodies use estimated bounding boxes. Check the actual package
and lead spacing before laying out a board or printing an enclosure.

## DIP switch banks

Find `dip-switch-4` and `dip-switch-8` under **Passive**. The banks model four
or eight independent single-pole, single-throw contacts. The
[Omron A6S-H drawing](https://components.omron.com/us-en/datasheet_pdf/A211-E1.pdf)
illustrates this style of slide switch.

Each inspector control corresponds to one numbered row. **ON** joins the two
terminals in that row for tracing, continuity and DC simulation. The slider
artwork shows the saved state. All switches start **OFF**. For example, a
four-position bank with `props` set to `{"switch1":"on","switch3":"on"}`
joins A1 to B1 and A3 to B3. A2 and B2 stay open, as do A4 and B4. These
names identify logical contacts. Match them to the physical pin numbering
on your package. The model omits contact resistance and bounce.

## Mini speaker

Find `speaker` under **Actuator**. Use `POS` and `NEG` for the two output leads
of your audio amplifier. Check the amplifier's wiring diagram before connecting
either lead to ground. Edit `impedanceOhm` and `ratedW` to match your speaker.
The [Adafruit miniature speaker specifications](https://www.adafruit.com/product/1890)
give 8 Ω nominal impedance and 0.25 W rated input, with 0.5 W maximum.
JumperBench records the rated value. It does not simulate audio, coil
resistance or amplifier loading.

## Quartz crystal

Find `crystal` under **Passive**. Connect `A` and `B` to the oscillator circuit
as shown in the controller documentation. This two-terminal quartz resonator
has no dedicated power pin. Edit `frequencyMHz` and `loadPf` for your part.
The [Abracon ABLS series drawing](https://abracon.com/Resonators/ABLS.pdf)
covers the 16 MHz, 18 pF example. Load capacitance describes the effective
load across the crystal. Choose external capacitors using the oscillator
design guide. Startup and clock operation require separate validation.
