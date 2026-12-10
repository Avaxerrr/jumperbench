# Charging and cell protection

JumperBench can solve configured linear battery charging and timed single-cell
protection inside the same circuit as supplies, cells, wires and loads. These are
electrical operating-point and event models. They do not establish that a physical
cell, charger assembly or protection circuit is safe.

## Stock models and their sources

The Adafruit USB LiPo Charger **PID 259 v1.2** uses the
**MCP73833T-AMI/MF**, rather than MCP73831. The stock configuration uses the
500 mA programmed current, 4.20 V regulation, 71.5% preconditioning threshold,
10% preconditioning current, 7.5% termination ratio and 96.5% automatic recharge
threshold. The AMI factory option has its safety timer **disabled**; the six-hour
FCI option must not be substituted for it. These values come from the
[Microchip MCP73833/4 datasheet](https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP73833-4-Stand-Alone-Linear-Li-Ion-Li-Polymer-Charge-Management-Controller-DS20002005.pdf),
including the product-option table. The assembly wiring and fixed THERM resistor
come from [Adafruit's charger documentation](https://learn.adafruit.com/li-ion-and-lipoly-batteries/usb-charging).

The bare **TI BQ29700DSER** uses its exact option-table settings from the
[TI BQ2970 datasheet, SLUSBU9I](https://www.ti.com/lit/ds/symlink/bq2970.pdf):

| Fault | Threshold | Continuous qualification |
| --- | --- | --- |
| Cell overvoltage | 4.275 V | 1.25 s |
| Cell undervoltage | 2.800 V | 144 ms |
| Charge overcurrent | V− − VSS ≤ −100 mV | 8 ms |
| Discharge overcurrent | V− − VSS ≥ 100 mV | 20 ms |
| Discharge short circuit | V− − VSS ≥ 500 mV | 250 µs |

These sense-voltage thresholds are **not pack current ratings**. The external
MOSFET resistance and wiring determine the corresponding current. A bare BQ29700
contains neither the external power MOSFETs nor a protected battery pack; they
must be present in the circuit to interrupt pack current.

## Linear charger behavior

A system power profile declares `charger` with input, battery and return pin IDs,
optional active-low open-drain status pins, and a strictly validated numerical
model. The model supports preconditioning, constant current, constant voltage,
qualified termination, automatic recharge, UVLO hysteresis, optional configured
safety timeout and temperature limits, die-temperature shutdown/recovery, and an
optional dissipation cap.

The DC prediction is:

```text
target = min(regulation voltage, input voltage − dropout)
CV current = max(0, (target − battery terminal voltage) / pass resistance)
output current = min(CC or precharge limit, CV current, configured thermal cap)
input current = output current + controller quiescent current
controller loss = Vin × Iin − Vbat × Iout
```

The CV branch is stamped as a Thevenin source, while the CC branch injects the
limited current. Matching input current is drawn from the actual connected
source. There is no active charging with an absent input source. Reverse charging
of the input through an idle charger is blocked by this model.

The stock pass resistance is a documented typical electrical approximation, not
a complete transistor or PCB thermal model. A configured 1 ms termination
qualification is a numerical assumption, not a guaranteed MCP73833 timing
specification. Stock AMI safety timing stays disabled. Input starvation or a
thermal current cap cannot be mistaken for a full battery merely because current
has fallen below the termination threshold.

All battery and LOAD connectors on PID 259 share their real copper node. It does
not provide independent load sharing or a power-path output. An external LOAD
therefore subtracts from cell charge current and can prevent termination. Battery
SOC integrates the **net signed battery-source current**, using the configured
cell capacity, OCV/SOC curve, internal resistance and charging efficiency.

The stock board's fixed THERM resistor does not measure cell temperature. An
explicit temperature command can exercise a configured software temperature
window; it does not create a temperature sensor on the physical assembly. Unknown
assembly LED/power-good overhead remains an explicit incomplete consumption item,
even though controller current and charge current are modeled.

## Protector behavior

A system profile declares `protection` with BAT, VSS, V−, COUT and DOUT pin IDs.
Each fault must remain continuously present for its configured delay. Interrupted
pulses reset the qualification timer. Faults, timers and recovery state persist
across operating points. The timeline inserts boundaries at fault deadlines,
even when the requested sampling step is much larger.

Normal high gate outputs follow BAT through an explicit numerical driver
resistance. Their modeled load current is drawn upstream from BAT. A disabled
discharge gate is pulled to VSS; the disabled charge gate is pulled to V−,
preserving the chip's reference behavior. The UV state includes the specified
BAT-to-V− pull-up approximation and reduced power-down quiescent current when
the standby condition is reached.

Recovery includes the option's overvoltage/undervoltage hysteresis and charger or
load-removal conditions. The 12 ms overvoltage and 8 ms other-fault recovery
holdoffs start when the fault is triggered, following the datasheet; they are not
extra delays restarted when the external condition first recovers. OVP suppresses
discharge fault detection and UVP suppresses charge-overcurrent detection where
the datasheet specifies it.

## State and timeline controls

State is advanced once per elapsed timeline interval, independently of nonlinear
solver iterations. Solving a DC point repeatedly cannot advance a charge timer
or turn a 250 µs pulse into a short-circuit trip. Persistent domains are stored
under `runtimeStates[boardId]`. Timeline commands use:

```json
{
  "timeSeconds": 20,
  "runtimeCommands": {
    "charger-board": {
      "charger": {
        "enabled": false,
        "batteryPresent": true,
        "junctionTemperatureC": 80
      }
    },
    "protector-board": { "protection": { "reset": true } }
  }
}
```

Enabled/presence/temperature controls remain latched until another command changes
them. `reset` is a one-shot command. Disabling a charger resets its cycle; disabling
the protector removes its gate drive. Input declarations and commands reject
unknown fields, invalid ranges and non-finite values.

## Validation and hardware work

Automated tests cover the documented option constants, analytic current/power
balance, CC/precharge/CV transitions, termination and recharge, interrupted fault
pulses, every BQ29700 fault delay, recovery hysteresis/holdoffs, stock connector
bonds, actual solver source current and timeline SOC flow. Synthetic fixtures
are analytical references, not instrument measurements.

Physical validation is still needed for a specific cell's OCV/SOC and hysteresis,
capacity/aging/temperature dependence, actual board current and programming
resistor tolerances, pass-transistor thermal regulation versus PCB cooling,
status LED current, protection threshold/delay tolerances, external FET behavior,
gate capacitance, body-diode and transient behavior, and real short-circuit
interruption. Supply ripple, switching transients and electrochemical dynamics
are not inferred from a sequence of DC points. Measured curves and equipment
conditions should be supplied as measured evidence instead of relabeling these
configured models as measurements.
