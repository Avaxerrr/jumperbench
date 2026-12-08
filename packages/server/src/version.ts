import { readFileSync } from "node:fs";

/** Works from both src/ and the published dist/ package. */
export const APP_VERSION: string = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
