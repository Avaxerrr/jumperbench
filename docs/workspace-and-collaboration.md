# Workspace, files and AI collaboration

## Code and files

Use the **Code & files icon** beside the new-tab **+** button in the bottom tab bar to open a lightweight source editor next to the canvas. It supports line numbers, search, editor undo, explicit Save / Ctrl+S, and syntax highlighting for Arduino/C/C++, Python, JavaScript/TypeScript and JSON. Markdown opens in a formatted Preview with a Source toggle for editing; other supported text files use plain text. **File → Saved Circuits** opens the saved-circuit manager. The focus filter expands sideways on hover; hovering previews a group and clicking locks the selection. Opening the panel hides the inspector to give the circuit room; the inspector can be reopened independently.

When opening a circuit, an agent can pass the current conversation's absolute local folder as `workspacePath` to `render_wiring_diagram`. JumperBench keeps that association with the saved circuit. It does not infer the conversation folder from the MCP server's working directory. A hosted chat Project is usable only if the host actually exposes its files locally.

For a locally served circuit, explicitly link a source folder:

```bash
jumperbench serve circuit.json --workspace /absolute/path/to/project
```

For a dedicated MCP server, `--workspace /absolute/path/to/project` supplies an explicit default; a render call's `workspacePath` takes precedence. Avoid setting a global default when different chats use different folders.

The editor reads the original files, not a separate code copy. It supports existing UTF-8 text files up to 256 KB, skips hidden/generated folders and symlinks, and excludes common credential filenames and binary types. File creation/deletion, terminal execution, compilation and flashing are outside this feature. Untouched open files refresh from disk every four seconds while the page is visible. Local edits are retained as browser drafts; if the file changes externally, saving the old version is rejected. Copy any edits you need before explicitly discarding a draft and reloading. Circuit undo and source-file undo are separate.

File browsing and saving use the app-only `workspace_files` tool or the companion server's `/api/workspace` endpoint. File content is not added to model context automatically. Reconnect an already-running MCP server after upgrading so it exposes the new tool and `workspacePath` argument.

## Circuit tools

| Tool | Visibility | Purpose |
| :--- | :--- | :--- |
| `render_wiring_diagram` | Model + App (`ui://jumperbench/viewer.html`) | Creates or opens the app. Returns compact model context; UI hydration travels in result `_meta`. Replacing an existing circuit requires its `expectedRevision`. Supports `dryRun` and HTML/SVG export. |
| `read_wiring_diagram` | Model + App, no new panel | Lists diagrams or reads one by `diagramId`; optional `boardIds` narrows component/wire details. Returns the revision needed to edit. |
| `edit_wiring_diagram` | Model + App, no new panel | Applies a patch to an explicit `diagramId` and `expectedRevision`. Rejects stale writes and updates the existing canvas. Returns changes, revision and safety results, not the full circuit/library. |
| `change_diagram_history` | Model + App, no new panel | Shared transaction undo/redo with `diagramId`, `expectedRevision`, `direction` and an idempotent `requestId`. |
| `manage_cad_assembly` | Model + App | Inspect and edit a circuit's [3D assembly](agent-cad.md), publish previews, check fit and prepare manufacturing files. CAD has its own revision and undo history. |
| `get_jumperbench_reference` | Model | Compact, topic-specific reference: workflow instructions, colors, or `query`-filterable components and saved `My Library` parts. Narrow queries (`≤ 5` component matches or board templates) expose effective pin IDs, including inherited defaults; component records include `pinIds`. `all` retains the complete reference. Structured keys stay present, with empty arrays for unrequested sections. |
| `get_diagram_updates` | App-only | Returns snapshots only when a known circuit/view revision changed; no model invocation. |
| `save_diagram_state` | App-only | Saves manual circuit edits with revision checks, plus checklist/colors/layout. Board/group moves opt into undoable layout revisions with `recordLayoutHistory`; checklist/colors/camera and legacy placement saves do not increment circuit revision. |
| `save_user_library` | App-only | Persists user-saved custom boards and parts in `My Library` across diagrams. |

The server owns each shared circuit and retains up to 40 undo/redo transactions or 512 KB of history per circuit across restarts. Manual and AI circuit edits use the same history. The view polls every 2.5 seconds while visible, pauses when hidden, and refreshes on return. Compact active-tab/selection context helps agents target the correct circuit; agents must still read the current revision before editing.

**Saved Circuits** shows all saved circuits, their last update, part/wire counts, disk usage and history usage. Open, Rename, Export, Clear history and Delete work directly in the app without invoking the model. Closing a tab keeps its saved circuit; deletion requires an explicit confirmation and removes the circuit file and its history. Another open view retains its local canvas after deletion and can save it with a new identity. Old tabs cannot recreate a deleted circuit automatically.

Storage uses a small `state.json` index and one JSON file per circuit in `circuits/`, under the configured data directory. Existing single-file installations migrate automatically. Circuit files are written before the index is atomically replaced; unreferenced circuit versions are cleaned up after successful publication. Older circuits are never deleted automatically. `list_saved_circuits` and `manage_saved_circuit` are app-only tools, keeping management schemas out of model tool lists.

Unconfirmed manual work is kept in browser storage. A stale draft never overwrites a newer shared circuit automatically: the user can keep it in a recovered tab and load the shared version. The UI distinguishes Saving, Saved, Disconnected and Conflict. Imports receive separate identities to avoid replacing an existing shared circuit accidentally.

After upgrading an already-running installation, reconnect the MCP server to refresh its tool schemas and reopen the viewer once to load the updated UI. An edit tool no longer requests another app panel; panel lifetime itself remains controlled by the MCP host. For a stable companion URL, configure `--live-port <port>` in the server launch arguments.

## UI updates and reconnect

For [software updates](software-updates.md#check-and-install), click the **JumperBench version** beside the GitHub link at the bottom of the right sidebar. A blue dot indicates an available release or a pending restart. The dialog includes manual and daily release checks.

The status strip at the top shows the loaded UI version and a short build fingerprint. Open it to compare the viewer with the running server, reconnect or refresh the existing view. UI checks run on opening, returning to the tab and once per minute while visible, without model calls. A rebuilt app resource has a new identity for MCP hosts that cache resources.

Refresh is explicit: it waits for confirmed circuit saves and blocks while source drafts remain unsaved. The live browser reloads its current URL; the MCP app fetches the packaged HTML through an app-only tool and replaces its existing document, without calling render or creating a new circuit. Host support for this document refresh still needs verification in each MCP host. Older running MCP server processes must be restarted once to expose the new app-only update tool.

Circuit sync retries every 2.5 seconds and when returning to the page or coming online. A hung read times out after 10 seconds. Reconnect requests an immediate retry; conflicts retain drafts and require their normal explicit resolution. An offline HTML export identifies its own build but cannot fetch server updates.
