# Power scenarios and measurement validation

JumperBench supports connected DC power models, timed operating scenarios and
comparison with recorded measurements. Catalog support labels identify the model
available for each entry. They do not certify hardware accuracy.

## Choose a model

Open **Add Part** and search `buck`, `step-down`, `boost` or `battery`. The generic
configured fixtures are editable examples, not ratings for a physical product.
Manufacturer entries retain their own evidence, conditions and support limits.
Filter by **DC modeled**, **Estimated**, **Reference** or **Unknown** to distinguish
an electrical model from a pinout reference. The Inspector explains the status.

In **Electrical power profile**, choose:

- **Load** for a black-box input with operating modes and explicit supply/return.
- **System** for own loads, internal connections, regulated outputs and manual
  GPIO powered from a declared logic rail. Unknown own consumption can remain
  unknown while the known paths and GPIO remain usable.
- **Converter** for a switching or linear stage. Linear stages use
  `Iin = Iout + Iq`; switching stages use output power and declared efficiency.
- **Battery** for a configured capacity, SOC/OCV curve, source resistance and
  optional charge/discharge current bounds.
- **Reference** when no consumption model is available.

Supply mappings are consistent across modes. Use explicit zero current/power for
an off load, and an **unknown** load when data is absent. External loads are
separate from a board's own load. Saving to My Library preserves the configuration.

## Wires and converter characteristics

Open a wire's settings to choose an explicit DC resistance or a copper conductor
length and either AWG or cross-section. Contact resistance can be added separately.
The resistance applies to that conductor; an ordinary two-wire connection needs
both its outgoing and return conductor configured. A bundled USB/barrel cable
uses its modeled positive and return paths. Existing unconfigured wires retain
the historical 0.1 ohm approximation.

The copper calculation is `R = 0.017241 × length_m / area_mm²` at 20°C, with a
linear resistance temperature correction `1 + 0.00393 × (T − 20)` and added
contact resistance. This is an annealed-copper approximation, not a wire ampacity,
insulation-temperature or fuse selection calculation. See the Bureau of Standards
[copper wire tables](https://www.govinfo.gov/content/pkg/GOVPUB-C13-0623ad8ee79f1b1d92b7a3d7465714eb/pdf/GOVPUB-C13-0623ad8ee79f1b1d92b7a3d7465714eb.pdf).
Derived values below the solver's resistance domain are rejected rather than
silently changed.

Advanced converter data can include:

- A load-current efficiency curve, interpolated between supplied points.
  Operation outside its range is explicitly provisional. It is not a complete
  efficiency surface over input voltage and temperature.
  The supported numerical efficiency range is 0.000001 through 1; smaller values
  are rejected before simulation. Measurement import also bounds magnitudes to
  the model's numerical domain and rejects overflow rather than passing infinity.
- A thermal resistance, ambient temperature and temperature limit. With a declared
  heat capacity, scenarios use a first-order thermal RC response. Without it, the
  calculation is steady-state `T = ambient + loss_W × thermal_resistance`.
  Thermal resistance depends on the board and environment; a package's JEDEC value
  is not a measured enclosure model. See ST's
  [thermal management guidance](https://www.st.com/content/st_com/en/technical-documents/an5036-guidelines-for-thermal-management-on-stm32-mcus-and-mpus-stmicroelectronics.html).
- An analytical continuous-conduction buck ripple estimate from inductance,
  capacitance, capacitor ESR and switching frequency. It checks its operating
  assumptions and reports unsupported boost/discontinuous cases. The estimate
  uses `ΔIL = Vout(1 − Vout/Vin)/(fL)` and
  `ΔVout ≈ ΔIL/(8fC) + ESR × ΔIL`. It does not execute a switching waveform or
  evaluate control-loop stability. See TI's
  [buck power-stage calculations](https://www.ti.com/lit/an/slva477c/slva477c.pdf).

Limits produce diagnostics. A current or temperature rating alone does not invent
a hardware shutdown characteristic. The bench-PSU fixture's configured channel
trips are a separate implemented fixture behavior.

## Run a timed scenario

In **Power Summary → Calculation scope**, choose **Run scenarios & compare
measurements**. Analysis uses a frozen copy of the circuit and controls.

1. Choose the starting power state, duration and sample interval.
2. Add events for operating modes, switches, manual GPIO or circuit power.
   **Device and power commands** accepts advanced JSON events with `runtimeCommands`
   and `componentProps`. Saved [behavior programs](behavior-programs.md) also run.
3. Run the scenario. The dialog yields between operating points and supports
   cancellation after the current solve.
4. Inspect source watts, integrated Wh, battery SOC, temperature, validity and
   diagnostics. Export the report with circuit, model inputs and build identity.

Scenarios are successive DC operating points. Startup demand is an explicitly
configured current-multiplier envelope following power-on, not a simulated RLC
startup waveform. Startup durations must be at least 0.000001 ms. Event and startup
boundaries are included, retaining exact configured endpoints across fractional
power-on times. Discharge cutoff boundaries are inserted when predicted within a time step.
Energy and state integration remain step-size dependent: reduce the sample
interval and compare results when accuracy matters. Runs are bounded to 2000
samples, including additional boundaries, to avoid unbounded work.

Battery SOC uses signed coulomb counting and supplied charge/discharge efficiency.
The OCV curve and resistance determine terminal behavior. Capacity does not imply
a current rating. Charging requires declared charge-current limits; full SOC and
unsupported charging conditions produce diagnostics. Separate [charger and
protection models](charging-and-protection-models.md) implement configured CC/CV
and delayed gate control with actual connected cells and external FETs. The battery
chemistry model itself does not infer balancing, aging, Peukert effects or
temperature-dependent chemistry from capacity alone.

## Compare recorded measurements

The same dialog accepts a JSON array with these fields:

```json
[{
  "sourcePinRef": "supply.V5",
  "voltageV": 4.98,
  "currentMa": 101.2,
  "basis": "measured",
  "conditions": "Example format only; replace with actual voltage, load, mode and temperature",
  "equipment": "Replace with instrument and setup identification"
}]
```

The example above illustrates the file format; its numbers are not a measurement
of a catalog product. Optional `powerMw` records an independently measured power;
otherwise power is calculated from recorded voltage and current. Optional
`measuredAt` is an ISO timestamp. Record instrument accuracy and wiring/test-point
details with the conditions. Comparison tolerances are user-configured acceptance
criteria, not manufacturer guarantees.

The **synthetic example** download is labeled `basis: "synthetic"` and generated
from the software model. Passing it checks the workflow, not measured hardware
accuracy. Measurements must identify one primary source terminal. Invalid,
powered-off or incompletely modeled supplied circuits do not pass validation.
An agreement at one operating point does not validate an entire voltage/load/
temperature range. Raw evidence should retain the exact model, assembly revision,
conditions, instrument and uncertainties.

See [electrical power profiles](electrical-power-profiles.md) for persistence,
aggregation, unknown data and numerical model limits.
