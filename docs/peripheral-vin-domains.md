# Breakout VIN and signal voltage domains

The AP2112 breakout records below accept a documented 3–5V supply at VIN. VIN is an input; 3Vo remains a separate 3.3V regulator output. The board-wide 3.3V label and conservative signal-pin limits describe the selected host wiring domain, not a prohibition on supplying VIN with 5V.

| Exact assembly | VIN | Host bus condition | Primary reference |
| --- | --- | --- | --- |
| Adafruit ADXL345 #1231 QT | 3–5V | SCL/SDA pull-ups follow VIN; direct sensor terminals remain 3.3V | [Pinouts](https://learn.adafruit.com/adxl345-digital-accelerometer/pinouts) |
| Adafruit BMP280 #2651 QT | 3–5V | Host clock/data pull-ups follow VIN; direct SDO remains 3.3V | [Pinouts](https://learn.adafruit.com/adafruit-bmp280-barometric-pressure-plus-temperature-sensor-breakout/pinouts) |
| Adafruit BME680 #3660 QT | 3–5V | Host clock/data pull-ups follow VIN; direct SDO remains 3.3V | [Pinouts](https://learn.adafruit.com/adafruit-bme680-humidity-temperature-barometic-pressure-voc-gas/pinouts) |
| Adafruit LSM6DSOX #4438 | 3–5V | Main SCL/SDA pull-ups follow VIN; direct outputs/auxiliary terminals remain 3.3V | [Pinouts](https://learn.adafruit.com/lsm6dsox-and-ism330dhc-6-dof-imu/pinouts) |
| Adafruit SHT40 #4885 | 3–5V | Host SCL/SDA pull-ups follow VIN | [Pinouts](https://learn.adafruit.com/adafruit-sht40-temperature-humidity-sensor/pinouts) |
| Adafruit VEML7700 #4162 QT | 3–5V | Host SCL/SDA pull-ups follow VIN | [Pinouts](https://learn.adafruit.com/adafruit-veml7700/pinouts) |
| Adafruit SCD41 #5190 | 3–5V | Stock jumper selects 3.3V I2C pull-ups independently of VIN | [Pinouts and jumper settings](https://learn.adafruit.com/adafruit-scd-40-and-scd-41/pinouts) |

The exact schematic revisions are linked in each component file. The six VIN-following buses declare a shared `signalDomains` capability in their system power profile. It maps the canonical host clock/data terminals to VIN and GND; no signal terminal is electrically bonded to VIN by this declaration. Wiring checks resolve enabled connected supplies and their return paths, then check the whole conductive bus, including connector bonds, against each connected terminal's declared maximum. A 5V pull-up bus connected to a 3.3V-only host produces a safety error and blocks a newly proposed connection. This applies whichever final wire establishes the unsafe circuit: bus, VIN or common return. A 3.3V bus with a compatible host is accepted.

Unconnected, disabled, conflicting or unreferenced supplies remain unknown/conflicting instead of becoming an assumed zero or 3.3V domain. Attaching an unresolved bus produces a warning. A label saying “level shifter” does not alter electrical topology. An actual translator's separately declared sides remain separate. Direct sensor outputs, auxiliary terminals and the distinct 3Vo regulator output retain their own limits. SCD41 retains its documented stock jumpers; changed physical jumpers require a correspondingly changed model.

Custom system profiles can declare the same capability without adding a component-specific safety check:

```json
"signalDomains": [
  { "supplyPinId": "VIN", "returnPinId": "GND", "pinIds": ["SCL", "SDA"] }
]
```

Supply, return and signal IDs must be canonical existing terminals. A signal can belong to only one domain. Reported state distinguishes a known domain voltage from unknown/conflicting supply conditions. These are HIGH-state voltage exposure checks, not I2C waveform execution, digital input-threshold certification, pull-up duty/current calculation or a model of bus capacitance and rise time.

SCD41's sensor itself is supplied directly from VIN with stock jumpers; its AP2112 powers the separate 3Vo/bus path. Its [manufacturer operating range is 2.4–5.5V](https://sensirion.com/products/catalog/SCD41), while the complete breakout VIN wiring range remains 3–5V. Current modes separately describe the [published 3.3V and 5V conditions](https://sensirion.com/media/documents/E0F04247/631EF271/CD_DS_SCD40_SCD41_Datasheet_D1.pdf#page=4): periodic, low-power periodic and five-minute single-shot averages are respectively 15/3.2/0.45mA at 3.3V and 11/2.8/0.36mA at 5V, with maximum sensor pulses of 205mA and 137mA. A configured ±0.1V applicability window around each published voltage is a modeling assumption. Outside that selected window the solver diagnoses unsupported consumption; changing VIN does not automatically select a different current mode. Unknown assembly overhead keeps totals incomplete.

Regression tests cover all six VIN-following domain mappings, compatible 3.3V/5V hosts, unsafe host exposure in each wiring order, connector paths, missing returns, disabled/conflicting supplies, the separate SCD41 jumper condition, canonical persistence, and unchanged direct sensor/3Vo limits. Power tests also cover each SCD41 5V average/peak scenario, direct VIN demand and separate regulated 3Vo; a mismatched 3.3V current scenario at 5V receives a range diagnostic. Bench verification is still required for actual input current, pulse timing, dropout versus load/temperature, bus waveforms and modified jumpers.
