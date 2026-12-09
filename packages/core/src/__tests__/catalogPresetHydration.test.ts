import { describe, expect, it } from "vitest";
import { getAllComponentTemplates, normalizeWiringSpec } from "../index.js";
import type { BoardSpec } from "../schema.js";

const normalize = (board: BoardSpec) =>
    normalizeWiringSpec({ title: "Catalog hydration contract", boards: [board], wires: [] }).boards[0]!;

describe("compact catalog preset hydration", () => {
    for (const preset of getAllComponentTemplates()) {
        it(`matches palette specification for ${preset.templateId}`, () => {
            const full = normalize({ ...preset.spec, id: "part", catalogId: preset.templateId });
            const compact = normalize({ id: "part", kind: preset.spec.kind, catalogId: preset.templateId });
            expect(compact).toEqual(full);
            expect(normalize({ id: "part", catalogId: preset.templateId })).toEqual(full);
        });
    }

    it("preserves explicit settings while merging partial preset properties", () => {
        const board = normalize({ id: "part", kind: "psu", catalogId: "bench-psu", name: "My supply", props: { dcVoltageV: 12 } });
        expect(board.name).toBe("My supply");
        expect(board.props).toMatchObject({ benchPsu: true, dcVoltageV: 12, usbEnabled: true });
        expect(board.pins.map(pin => pin.id)).toEqual(["USB", "DC_OUT", "V5", "GND"]);
    });

    it("gives an explicit manufacturer template precedence over a conflicting catalog preset", () => {
        const expected = normalize({ id: "part", template: "raspberrypi/pico-w", catalogId: "bench-psu" });
        const actual = normalize({ id: "part", template: "raspberrypi/pico-w" });
        expect(expected.pins).toEqual(actual.pins);
        expect(expected.kind).toBe(actual.kind);
        expect(expected.props).toEqual(actual.props);
        expect(expected.name).toBe(actual.name);
    });

    it("preserves explicitly supplied per-instance pins and presentation", () => {
        const board = normalize({ id: "part", catalogId: "sensor-i2c", name: "Owner socket", subtitle: "Custom carrier",
            pins: { left: [{ id: "LOCAL_POWER", role: "power_vcc", voltage: "3.3V" }, { id: "LOCAL_RETURN", role: "gnd" }] } });
        expect(board.pins.map(pin => pin.id)).toEqual(["LOCAL_POWER", "LOCAL_RETURN"]);
        expect(board.name).toBe("Owner socket");
        expect(board.subtitle).toBe("Custom carrier");
    });

    it("leaves unknown historical catalog identifiers inert", () => {
        const expected = normalize({ id: "part", kind: "resistor", value: "220Ω" });
        const actual = normalize({ id: "part", kind: "resistor", value: "220Ω", catalogId: "owner/unknown-historical-preset" });
        expect(actual.pins).toEqual(expected.pins);
        expect(actual.props).toEqual(expected.props);
        expect(actual.value).toBe(expected.value);
    });
});
