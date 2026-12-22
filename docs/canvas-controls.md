# Canvas controls

## Take a tour or see what's new

On your first visit, choose **Start tour** for a guided look at the
workbench or **What's new** for feature highlights. You can start working
immediately. Clicking elsewhere hides the invitation without using up your click.
**Maybe later** hides it for this tab session. The **×** dismisses the
invitation for this feature release.

Open **?** in the zoom controls or press **?** on the canvas to find
**Take a tour** and **What's new** again. Use **Back** and **Next** or
the arrow keys. **Skip** or **Escape** exits without changing the circuit.
The guide only points to available controls.

The local server remembers your choice in the data folder shared by the
workbench and MCP. The browser demo uses browser storage. A new major or
minor release can offer fresh highlights. Patch updates keep your choice.

## Workbench controls

Pin labels follow each board's naming: an ESP32 `4` is GPIO4, while a Nucleo
`D4` is its Arduino-style header name. The NUCLEO-G431KB maps D4 to PB7 at
connector position CN4.7. These names are not interchangeable. Hover a pin for
its canonical wiring endpoint, physical position, aliases and restrictions; the
board's **i** pinout table also shows and searches physical positions.

The canvas and SVG export show compact labels without automatically appending
every header position. Repeated non-power labels use a short position suffix
when needed, such as `RESV 2` and `RESV 3`. Unused pins keep readable text and a
subdued contact; their unused restrictions remain in the pin details.

The Inspector's **Power Summary** keeps simulated current, the planning estimate,
and compact rail readings visible. Parts without current data appear as a count;
expand it to see and locate them. Expand a rail for its full name, limit basis and
known/unspecified loads. Unspecified draw is excluded from estimates, so those
rail readings remain marked **Incomplete**. The card initially shows up to three
rails plus any additional overloaded rails; **Show more rails** reveals the rest.
Estimated limits retain **est.** labels and do not certify hardware capacity.

With simulation power on, controller headers use one compact row for the live
board power reading and optional **USB ON/OFF** toggle. The reading distinguishes
USB, external power and an unpowered board; turning USB off can leave a board
powered through its external supply. Click the USB control, or focus it and press
Enter/Space, to toggle its simulated supply. The normal subtitle returns when
simulation is off or in Build; header hover details retain it while powered.

Workbench uses **A** for quick component search, including saved custom parts,
and **Shift+A** for the full catalog. Search appears at the last canvas pointer
position, or the visible canvas center when there is no pointer position. Use
arrow keys and Enter to choose a result, Escape to close, and Tab to navigate
controls normally. Right-click opens actions for the object under the pointer.

In **Add Part**, click once to select a card and review its source, name and
value. Use **Add** to place it, or double-click the card to place it immediately.
Double-click also works on **My Library** rows. Toolbar additions appear to the
right of the circuit, with the canvas panning to reveal the part when needed.
Opening the catalog from a canvas context menu places it at the chosen point.

Quick Add remembers the last eight distinct catalog or library entries placed
from Quick Add or the full catalog. Configured parts keep their selected preset
and custom catalog settings so you can reuse a value or LED color. Star a
result to pin it above recent parts.
**Clear recent** keeps favorites. These preferences stay in this browser when
local storage is available. Search still covers the entire catalog and library.

| Command | Shortcut |
| --- | --- |
| Select tool / hand tool | V / H |
| Wire cutting tool | K |
| Temporarily pan | Hold Space and drag |
| Fit entire circuit / focus selection | F / Shift+F |
| Select all components | Ctrl+A |
| Duplicate selected components | Ctrl+D |
| Copy / cut / paste components | Ctrl+C / Ctrl+X / Ctrl+V |
| Rotate clockwise / counterclockwise by 90° | R / Shift+R |
| Create group / ungroup | G / Shift+G |
| Edit selected component, group, or wire | Enter |
| Delete selected components or disconnect selected wire | Delete |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y |
| Simulation power / multimeter / net trace | P / M / T |
| Help | ? |

Command replaces Ctrl on macOS. Keyboard handlers, the in-app shortcut list, and
control hints use `packages/ui/src/state/shortcuts.ts` as their source.

### Copy, paste and rotate

Select one or more components and use the shortcuts or right-click a selected
component. **Duplicate** moves the copy into free space and leaves the clipboard intact.
When a paste would overlap an existing part, the whole selection moves together
to a nearby clear position. Existing components stay in place.
**Copy** and **Cut** use the workbench clipboard, which is shared between
circuit tabs in the current viewer until you reload or close it. Right-click
empty canvas to paste there, or press **Ctrl+V** at the pointer. With no
pointer position in a new tab, paste starts at the center of the view.

Copies keep part settings, orientation, relative layout and wires with both
ends selected. New parts and wires receive their own IDs. External wires and
group frames stay behind. Cutting removes the selected parts and all attached
wires. Undo a paste in the destination tab and undo a cut in the source tab.
Use **Select contents** on a group to edit its members together.

Rotation turns the selection around its center and reroutes wires to the same
terminals. Layout lock disables rotation. The optional board field `rotation`
stores clockwise degrees (0, 90, 180 or 270). Omitted angles mean zero.
Older viewers that ignore this field display the original orientation.

### Wire and diagnostic tools

With **K** active, drag the left mouse button across wires to preview a cut.
Release to disconnect the highlighted wires as one undoable operation. Escape
cancels an active stroke; another Escape exits the tool. Blur, pointer cancellation,
and switching sheets or modes discard unfinished strokes. The tool remains
active for repeated strokes. V returns to selection. Alt-click, Ctrl-right-click,
and Ctrl-right-drag no longer disconnect wires. Backspace no longer deletes
components, and X no longer invokes different flip operations on different parts.
Terminal orientation and pin-layout controls remain available in the inspector.

Meter/Trace and canvas tools exclude each other: enabling Meter or Trace through
its shortcut or toolbar button leaves cutting, while selecting K, V or H exits
the diagnostic tool. Switching tools discards any unfinished cut. A circuit or
routing update also cancels a pending gesture so it cannot cut wires that were
not part of its preview.

Middle drag and right drag pan; a right click without a drag opens the context
menu. Scroll zooms around the pointer. Click a pin and then another pin to wire.
Shift-click a component adds or removes it from a manual multi-selection;
Shift-click a wire toggles its checked state. Clicking a named group selects the
frame, while dragging its heading moves its contents together.

Build uses Space to mark the current connection wired and advance, and Left/Right
arrows to step through connections. Escape closes an active connection overview
before a subsequent press exits Build. F and Shift+F remain available. Build
does not allow component movement, layout editing, or wire deletion.

Text inputs, editors, menus, and dialogs own their keyboard input. Native button
activation is preserved: Space on a focused button activates that button. Undo
and redo remain available from ordinary toolbar buttons, but never override a
text editor or an open dialog. Held keys and IME composition cannot repeatedly
trigger canvas commands. Escape dismisses only the active interaction or overlay.
