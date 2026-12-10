# Passive DC model scope

The power-support label describes the calculation that exists for a component.
A part can have a useful DC conduction model without a VCC/GND pair or an internal
current source. Such a part should not be described as a pinout-only reference.
Its energy comes from the actual wired sources and its consumption follows the
terminal voltages.

| Catalog part | Implemented calculation | Inputs that still need measurement or another model |
| --- | --- | --- |
| Vishay NTCLE100E3103JB0 | Existing nominal10000Ω resistance at25°C; divider and source power can be calculated | Temperature curve, resistance tolerance, ambient/mounting conditions, self-heating and thermal response. The fixed reference does not generate temperature readings. |
| Adafruit CdS photocell #161 | Existing shared resistor simulation with editable `resistanceOhms`, initially10000Ω as a configured example | Actual unit resistance at the selected illumination. No lux, optical response, temperature or aging relationship is inferred from the preset. |
| Vishay 1N5819-E3/54 | Existing diode-family model with configured0.60V offset,5Ω numerical series resistance and reverse-off approximation | Actual I–V/temperature behavior, leakage, breakdown, switching, surge energy, thermal limits and flyback protection. The numerical resistance is not a fitted device curve. |
| Keyestudio KS0140 28BYJ-48,5V | Existing stepper-family model with four nominal50Ω common-to-end DC windings | Fitted motor resistance/tolerance and actual driver sequence; inductance, back-EMF, flyback, heating, rotation, gearing and torque. |

The [Vishay NTC datasheet](https://www.vishay.com/docs/29049/ntcle100.pdf) identifies
the reference-temperature resistance and tolerances. The
[Adafruit photocell page](https://www.adafruit.com/product/161) and its linked
component data do not establish one calibrated light/resistance curve across all
supplied units. The editable resistance scenario preserves that uncertainty.

The [Vishay rectifier datasheet](https://www.vishay.com/docs/88525/1n5817.pdf)
specifies the1N5819 maximum forward voltage at its stated current and thermal
conditions. Using that voltage as a constant offset is a software approximation,
not a claim that every current has the same drop. The
[Keyestudio motor reference](https://docs.keyestudio.com/projects/KS0140/en/latest/docs/KS0140.html)
provides the selected5V assembly's nominal50Ω winding resistance.

These records retain their canonical contacts, component kinds and firmware
restrictions. They do not acquire controller GPIO, a USB source or fabricated
sensor output. Resistance/current examples should be set to measured conditions
before using the result as a hardware prediction.

ULN2003A,4N35,IRLZ44N and the Zener/TVS references need different transfer or
breakdown behavior; the resistor or forward-diode model is not a substitute. A
bare relay needs floating-coil and contact behavior, and a USB–TTL cable needs an
explicit host/input path. They are not automatically turned into another part
family to improve a coverage count. Functional relay/driver/PIR simulations also
need their own behavioral power integration rather than an aggregate override
that would discard switching or signal behavior.
