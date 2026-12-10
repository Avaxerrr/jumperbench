# Canvas controls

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

| Command | Shortcut |
| --- | --- |
| Select tool / hand tool | V / H |
| Wire cutting tool | K |
| Temporarily pan | Hold Space and drag |
| Fit entire circuit / focus selection | F / Shift+F |
| Select all components | Ctrl+A |
| Create group / ungroup | G / Shift+G |
| Edit selected component, group, or wire | Enter |
| Delete selected components or disconnect selected wire | Delete |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y |
| Simulation power / multimeter / net trace | P / M / T |
| Help | ? |

Command replaces Ctrl on macOS. Keyboard handlers, the in-app shortcut list, and
control hints use `packages/ui/src/state/shortcuts.ts` as their source.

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
