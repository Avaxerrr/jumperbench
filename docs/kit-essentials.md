# Starter-kit wiring and packages

Use **Add Part** to search for a component. Select a card to see its source link
when available, or double-click to place it. The **Generic** label means the
part represents a common arrangement. Check your part's contact order, rated
conditions and mounting dimensions before relying on it for a physical build.

## DC barrel input

Search for `barrel` under **Connectors**. Choose the plug outside and inside
diameters, then choose whether your jack has a switched contact.

| Plug | Two solder tabs | Three solder tabs |
| --- | --- | --- |
| 5.5 × 2.1 mm | `barrel-jack-5521` | `barrel-jack-5521-switched` |
| 5.5 × 2.5 mm | `barrel-jack-5525` | `barrel-jack-5525-switched` |

**Plug** (`DC_IN`) represents the complete external cable. It is separate from
the solder tabs. In a diagram, wire `bench-psu.DC_OUT` to this port using
the actual board IDs. Connect the load between `CENTER` and `SLEEVE`.
These presets assume a positive center and a negative sleeve. The supply
sets the voltage. A jack provides no voltage conversion.

Set **Plug state** to **Removed** to disconnect the supply and return. On
switched variants this joins `NC` to `SLEEVE`. Check which contact actually
switches on your socket. The [CUI PJ-002B-SMT drawing](https://media.digikey.com/pdf/Data%20Sheets/CUI%20Inc%20All%20Brands%20PDFs/PJ-002B-SMT.pdf)
illustrates one package. The generic 3D body is an estimate. Measure the
panel opening, board offset and plug clearance separately.

## Switches and RGB LEDs

- **Passives** includes `button-tactile-4pin`. A1 and A2 share a contact, as
  do B1 and B2. Press the normally open button to connect the two sides.
  The A and B names describe electrical pairs. Verify them against a drawing
  such as [Omron B3F](https://omronfs.omron.com/en_US/ecb/products/pdf/en-b3f.pdf)
  or a continuity measurement.
- **Sensors** includes `switch-tilt`. Toggle it manually to represent the two
  static states of a [ball tilt switch](https://learn.adafruit.com/tilt-sensor/using-a-tilt-sensor).
  The 3D viewer does not drive the contact from orientation.
- **Active** includes `rgb-led-4pin-common-cathode` and
  `rgb-led-4pin-common-anode`. These draw four bottom leads in R, COM, G, B
  order. Match the polarity and lead order to your actual LED. Use a series
  resistor for each channel as illustrated in the
  [Adafruit RGB LED guide](https://learn.adafruit.com/adafruit-arduino-lesson-3-rgb-leds/breadboard-layout).
  The earlier side-connected presets remain available for existing diagrams.

## Vishay parts

| Catalog ID and source | Model scope |
| --- | --- |
| [diode-1n4148](https://www.vishay.com/docs/81857/1n4148.pdf) | DO-35 signal diode with a black cathode band. The 0.7 V drop approximates a DC operating point. The 300 mA continuous limit and 150 mA average rectified limit apply under different conditions. The solver does not calculate switching transients or thermal limits. |
| [vishay/tsal6200](https://www.vishay.com/docs/81010/tsal6200.pdf) | 940 nm infrared emitter. The 1.35 V typical drop uses the datasheet's pulsed test at 100 mA. The purple tint is a diagram cue. The current limit is an absolute rating. |
| [vishay/tept4400](https://www.vishay.com/docs/81341/tept4400.pdf) | Ambient light phototransistor with logical collector and emitter contacts. Light response and collector current are outside the model. |
| [vishay/tsop38238](https://www.vishay.com/docs/82491/tsop382.pdf) | 38 kHz receiver with OUT, GND and VS on pins 1, 2 and 3. Wiring reference only. No decoding, optical link or supply draw is simulated. |

## Package settings

Resistor wattage selects an estimated axial body. Capacitor body dimensions can
be entered in millimeters. Zero uses a package estimate. For a transistor choose
TO-92 or TO-220 and set the lead order from the device marking and package
drawing. For potentiometers choose rotary or trimmer. Saved 3D size overrides
take precedence. Verify dimensions and tolerances on your actual component.

For an AI-authored diagram, call `get_jumperbench_reference` with topic
`components` and a specific query such as `barrel-jack-5521-switched`.
Use the returned `templateId` as `catalogId`, preserve the stock pins and
rotate the component as a unit. For example, the following diagram exercises
the jack with a 5 V bench supply and 1 kΩ test load.

```json
{
  "title": "DC input check",
  "boards": [
    { "id": "s", "catalogId": "bench-psu", "props": { "barrelVoltageV": 5 } },
    { "id": "j", "catalogId": "barrel-jack-5521-switched" },
    { "id": "r", "kind": "resistor", "props": { "resistanceOhms": 1000 } }
  ],
  "wires": [
    { "from": "s.DC_OUT", "to": "j.DC_IN" },
    { "from": "j.CENTER", "to": "r.A" },
    { "from": "r.B", "to": "j.SLEEVE" }
  ]
}
```

With the plug inserted and power on, the resistor should draw about 5 mA.
Removing the plug should bring the current to zero. See also
[ICs and displays](kit-ics.md), [switch banks, speakers and crystals](kit-passives.md)
and [bench power accessories](motors-power.md).
