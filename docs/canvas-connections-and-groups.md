# Board connections and canvas groups

In **Workbench**, click a board body or select it in Parts to highlight all wires
directly attached to its pins. Other wires dim. The inspector lists the board's
connections, destinations and Wired/To wire status. Choose a connection to focus
that individual wire. The inspector retains the board's connection list while
the wire is focused; Delete targets the wire. Click the board again or use
**Clear wire** to show all its connections. Hover
tooltips remain available without replacing the board's connection view. Empty
canvas or Escape clears the selection. Trace Net and the multimeter keep their
own highlighting behavior.

## Trace a pin

In Workbench, right-click a pin to preview **Direct connections**, **Trace
entire net** or an individual wire. Hover or focus a menu action to preview
it, then select it to keep the highlight. Right-click a component for
**Trace by pin**, or a wire for its net, endpoints and connected components.
The Inspector groups wires by pin and offers **Trace net** beside each group.

Press **T** over a pin to trace it immediately. Away from pins, **T** toggles
the Trace tool. A normal pin click still starts wiring when no tool is active.

- **Direct** shows only wires touching the selected pin.
- **Entire net** follows shared terminals and internal connections. This
  is the default. A wire continuing from a display's supply pin to a resistor
  appears here even if it does not touch the starting board.
- **Through series parts** extends the highlight through supported components
  such as resistors. This can span several electrical nets.

Open the wire count to preview or select one wire. **Show all** restores the
selected scope. **Isolate** hides unrelated wires and **Fit** frames the
highlighted connections. **Clear** leaves the tool ready for another pin.
**Escape** exits Trace after any open context menu is dismissed.

## Build and groups

In **Build**, select a board or click a named group's heading, then use **Show all
connections**. The button identifies the selected board or group. A group view
includes all wires attached to its members, including connections outside the
frame, and shows each wire once. Manual multi-selection is not treated as a named
group. The active wiring step and its endpoint boards stay prominent even when
outside the selected group. This does not check wires, change the checklist sequence or
advance to another board. Use the toggle again, click empty canvas, or press Escape
to clear this view. Escape then resumes its usual Exit Build action.

Group names and membership follow current edits, undo and shared updates. Removing
the selected group or changing projects/modes clears its overview; restoring a
removed group does not automatically reopen it. Selecting another component or
group changes the button's target and leaves its overview off until enabled.

To create a **canvas group**, Shift-click or lasso multiple components in
Workbench, then choose **Create group**. Enter a name, choose a color, and select
the members. Selecting a component already in another group explicitly transfers
it; the editor shows its previous group. Each component belongs to at most one
frame. Groups are flat and stay expanded.

Drag a frame's header to move its components together, preserving their exact
spacing. Layout lock prevents movement. Individual components can still move
independently and the frame follows their bounds; geometric overlap does not
automatically change membership. Use the frame's **Edit** button to rename it,
recolor it, add/remove members, or **Ungroup components**. Ungrouping leaves the
components and wires intact. Deleting a component removes stale membership; an
empty group disappears.

Selecting a frame does not select its components for editing. Its action bar
offers group editing, arrangement, and ungrouping. Click a component to select
and move that individual component; deliberate Shift/Ctrl multi-selection still
moves the selected components together. **Arrange contents** lays out members
with spacing while keeping other components fixed. Whole-group arrangement
includes frame headings/padding and other fixed frames in its clearance checks.
The context menu's **Arrange contents** submenu offers Grid, Horizontal row and
Vertical column. Align Left/Top are available
for explicit component selections and are disabled when the proposed placement
would overlap another component or its terminals.

Right-click a component for **Disconnect all**, or a group for
**Disconnect external** (preserves internal wiring) and **Disconnect all**.
Icons identify actions, shortcuts appear in a separate column, and count badges
show the affected wires. Hovering or focusing a disconnect action
previews them. Each disconnect operation supports one-step undo. Group membership,
component settings, and positions stay intact. Build does not expose disconnect
or arrangement actions.

Frames remain visible in Build; editing and movement belong to Workbench. They do
not change simulation, wiring, wire filters or guided Build order. Groups and
positions persist with the saved project, and group edits/moves support undo/redo.
JSON specs retain frame membership; layout positions remain in the project's
saved desk state, as with other board placement. SVG exports draw the frames at
their current positions. Custom component families use the same board IDs and
need no group-specific registration or UI changes.

See [the spec reference](spec-reference.md) for the optional `canvasGroups` field
and MCP edits. Existing circuits without that field continue to work.

See [canvas controls](canvas-controls.md) for the keyboard and mouse interactions.
