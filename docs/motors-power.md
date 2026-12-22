# Brushless motors and DC distribution

In **Add Part**, search by manufacturer, size or KV, for example `EMAX 2207 1900KV`.
Use `motor-brushless` for a user-defined motor. In the inspector, enter its stator
code as text (to keep leading zeros), KV, supply reference, shaft diameter,
mounting pattern and overall dimensions. The generic starting values are examples.

## Winding and package references

| Product and source | Stock catalog IDs | Manufacturer input or pack information | Envelope in mm |
| --- | --- | --- | --- |
| [iFlight XING2 2207](https://shop.iflight.com/xing2-2207-4s-6s-fpv-motor-unibell-pro1464) | `iflight/xing2-2207-1855kv`, `iflight/xing2-2207-2755kv` | 24 V and 16 V respectively | Ø29.08 × 32.6 |
| [EMAX ECO II 2207](https://shop.emaxmodel.com/products/emax-eco-ii-series-2207-3-6s-1700kv-1900kv-2400kv-brushless-motor-for-rc-drone-fpv-racing) | `emax/eco-ii-2207-1700kv`, `emax/eco-ii-2207-1900kv`, `emax/eco-ii-2207-2400kv` | 3–6S for 1700/1900, 3–4S for 2400 | Ø27.5 × 33.2 |
| [BETAFPV 1103](https://betafpv.com/products/1103-brushless-motors) | `betafpv/1103-8000kv`, `betafpv/1103-11000kv`, `betafpv/1103-15000kv` | Recommended 3S, 2S and 1S respectively. BETAFPV specifically warns against 3S with the 11000KV version. | 14 high. The 14 diameter is a placeholder, so the envelope is estimated. |
| [BETAFPV 0802SE, 2022 revision](https://betafpv.com/collections/globo_basis_collection/products/0802se-22000kv-brushless-motors) | `betafpv/0802se-2022-19500kv` | 1S | 10.5 × 10.5 × 13.8 |

Use the exact winding and revision. The reference data stays with the original
product when you edit properties. Recheck the actual ratings after customization.
The iFlight voltages are the values listed on that product page. They do not
define a universal voltage limit for every 2207.

The three phase contacts are `U`, `V`, `W`, also called A, B and C. These are
logical names. Check the actual plug arrangement and lead colors. See the
[Hobbywing phase connection example](https://www.hobbywing.com/en/uploads/file/20221103/dcb3b2d0fa0c2bd71981a857d5dc463f.pdf).
Each phase has its own net in the wiring reference. Motor windings, ESC
commutation, current under load, thrust and temperature are outside the DC model.
KV, idle current and peak current do not determine the operating load.

In **3D → Layout**, review each motor's outer dimensions. A manufacturer
envelope describes the published bounding dimensions. The rendered bell,
shaft, center anchor and mounting details are illustrative. No mounting holes
are generated. Account separately for lead exit, propeller clearance and mounting
hardware. Use a [verified part reference](cad-references.md) before designing a mount.
Saved layout overrides can supersede the dimensions in the component inspector.

## DC power components

- Search `LiPo 1S` through `LiPo 6S`. The 1S entry retains `battery-lipo`.
  The other entries use `battery-lipo-2s` through `battery-lipo-6s`.
  All retain `POS` and `NEG`. These nominal DC fixtures use
  [3.7 V per series cell](https://learn.sparkfun.com/tutorials/battery-technologies/all).
  Enter pack-specific impedance and current limits. Verify the full-charge
  voltage separately. No balance connector, protection or discharge curve
  is assumed. Pouch dimensions are illustrative.
- `pdb-quad` is an ideal passive distribution board. `VBAT` connects to
  `V1` through `V4` and `GND` connects to `G1` through `G4`. Each tap
  sees the input voltage. There is no onboard regulator or fuse model.
- `bec-ubec-configured` represents a non-isolated switching battery
  eliminator circuit. The input pair is `VIN` and `GND`. The output pair
  is `VOUT` and `OUT_GND`. The two returns are bonded. The output draws
  its power from the input. Edit the DC converter profile to match your
  hardware, including voltage range, efficiency, load limit and quiescent draw.
  The initial 5 V / 3 A scenario is synthetic. A
  [commercial UBEC](https://www.hobbywing.com/en/products/ubec-3a-2-6s99)
  illustrates why the physical voltage selector must be checked.

For a simulation exercise, connect a 4S nominal pack to the PDB, a BEC to
the first tap pair and a 1 kΩ resistor across the BEC output. With the default
settings, expect roughly 14.8 V at the PDB and 5 V across the resistor,
drawing about 5 mA through it. These results apply to the example DC circuit.

## Bench power accessories

The `mb102-breadboard-supply` represents a common MB102 layout. It references
the [Handson / YwRobot V2 drawing](https://www.handsontec.com/dataspecs/mb102-ps.pdf).
Use the two jumper controls to route each rail to a fixed header contact.
Selecting the same voltage for both outputs connects their positive contacts.
Both returns stay connected, even when the jumpers are off. This is a wiring
and continuity reference. The DC barrel input does not generate simulated
regulated rails. USB power, switch behavior and duplicate physical pads
are omitted. Check the jumper position and polarity on the actual module.

The generic `bridge-rectifier` models a four-diode bridge with an editable
forward voltage. Connect a DC source across `AC1` and `AC2`, and a load
across `POS` and `NEG`. Reversing the source preserves output polarity.
A [Vishay bridge datasheet](https://www.vishay.com/docs/88769/w005g.pdf)
illustrates a physical package. The model is generic and the contacts use
logical positions. It covers only static DC operating points. AC waveforms,
surge ratings and reverse breakdown are outside this model.
