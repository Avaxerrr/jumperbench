/** Compatibility facade; component behavior lives in parts/<kind>/. */
export * from "./parts/properties.js";
import { listComponentDefinitions } from "./parts/registry.js";
export const BUILTIN_COMPONENT_GUIDES = listComponentDefinitions().flatMap(d => d.guide ? [d.guide] : []);
