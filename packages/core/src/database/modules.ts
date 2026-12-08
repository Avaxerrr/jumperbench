/** Compatibility export; each model is defined under parts/boards/. */
import { BUILTIN_BOARDS } from "../parts/boards/index.js";
export const MODULE_DATABASE_ENTRIES = BUILTIN_BOARDS.filter(entry => entry.spec.kind !== "mcu");
