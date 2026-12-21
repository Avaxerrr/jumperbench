# Planning a perfboard in 3D

Open a circuit and choose **3D** in the toolbar. Press **Esc** to return to the circuit.
Moving a body in 3D leaves its schematic position, connections and build progress intact.

## Set up the board

1. In **Board**, enter the measured width, depth and thickness in millimetres.
   Check the hole pitch, column count and row count. The grid is centered.
2. Switch to **Top** to compare the layout with your board. Columns run left to right.
   Row 01 is at the front. The center of the board is (0, 0).
3. In **Parts**, choose a body and enter its dimensions. **Lift** is the gap from the
   top face of the board to the bottom of the body. Clear **Include on board** for
   external devices such as a fan mounted to the case.
4. Use **Move parts** to drag a part from above. **Pitch snap** moves it in increments
   of one hole spacing from its current position. Turn snap off for fine adjustments
   or type **Center X** and **Center Y**. Positive Y points toward the back.
   Rotate the selected part clockwise with **R** or the angle button in **Parts**.

The viewer starts with a 50 × 70 × 1.6 mm board and 2.54 mm pitch unless it finds
a size such as `50 × 70 mm` in the circuit title. A description such as
`A–R left to right, 01–24 bottom up` supplies grid counts. A subtitle such as
`B17–24 • H17–24` or `A13 / E13` places a body at the midpoint of the referenced
holes. Check orientation and pin alignment against the real part. Components without
usable references start in rows. Changing the grid can change these starting positions.

## Inspect a case

Drag to orbit, right-drag to pan and scroll to zoom. Use **Measure** and click two
surfaces to see their straight-line distance, horizontal separation and height
difference. Click again to start a new measurement. **Links** shows electrical
connections between body centers. Selecting a part filters those links.

In **Enclosure**, enter the case's **inside** dimensions and the distance from
the floor to the underside of the board. The viewer assumes a centered board.
A negative clearance means the assembly crosses that boundary. Choose a warning
to inspect the affected part. Use **Front** or **Side** to check headroom.

For example, a 3 mm standoff, 1.6 mm board and 12 mm body raised 2 mm need
18.6 mm of inside height. A 20 mm case leaves 1.4 mm above that part.

**Before printing**, measure the actual board and components. Models are estimates
and fit checks use rectangular body bounds. Allow room for solder, leads, mounting
hardware, cable bends, connector access and print tolerances. The case overlay
represents free space and does not generate a printable enclosure.

## Save and export

- Layout settings are saved per circuit in the current browser when storage is
  available. Use **Board → Save layout** to keep a JSON backup or transfer settings
  to another browser or preview URL. **Load layout** matches edits by component ID.
- **Reset** restores the estimated layout. Undo and redo are available while the
  viewer is open, including after reset or loading a file.
- **Export GLB** downloads the board and included parts at physical scale in glTF
  metres. Import the file as glTF 2.0 in Blender. The case guide, labels, ruler
  and connection lines stay in the viewer.
- Interactive 3D and GLB export require WebGL 2. A flat view and the layout fields
  remain available if the browser cannot create a 3D view.
