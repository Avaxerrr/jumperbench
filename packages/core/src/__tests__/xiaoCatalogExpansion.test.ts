import { describe, expect, it } from "vitest";
import { boardToLibrarySpec, extractFirmwarePinMap, generateFirmwarePinMap, getBoardDatabaseEntry, getPartCapabilities, lookupPinProfile, normalizeWiringSpec, resolveBoardPin } from "../index.js";
const maps: Record<string, string[]> = {
  rp2040: ["GPIO26","GPIO27","GPIO28","GPIO29","GPIO6","GPIO7","GPIO0","GPIO1","GPIO2","GPIO4","GPIO3"],
  rp2350: ["GPIO26","GPIO27","GPIO28","GPIO5","GPIO6","GPIO7","GPIO0","GPIO1","GPIO2","GPIO4","GPIO3"],
  samd21: ["PA02","PA04","PA10","PA11","PA08","PA09","PB08","PB09","PA07","PA05","PA06"],
  nrf52840: ["P0.02","P0.03","P0.28","P0.29","P0.04","P0.05","P1.11","P1.12","P1.13","P1.14","P1.15"],
  esp32c6: ["GPIO0","GPIO1","GPIO2","GPIO21","GPIO22","GPIO23","GPIO16","GPIO17","GPIO19","GPIO20","GPIO18"],
  esp32c5: ["GPIO1","GPIO0","GPIO25","GPIO7","GPIO23","GPIO24","GPIO11","GPIO12","GPIO8","GPIO9","GPIO10"],
  mg24: ["PC00","PC01","PC02","PC03","PC04","PC05","PC06","PC07","PA03","PA04","PA05"],
  ra4m1: ["P014","P000","P001","P002","P206","P100","P302","P301","P111","P110","P109"],
};
describe.each(Object.entries(maps))("XIAO %s", (slug, pads) => {
  const template = `seeed/xiao-${slug}`;
  it("preserves the physical edge order and each distinct chip alias through save/reload", () => {
    const d = normalizeWiringSpec({ title: "XIAO", boards: [{ id: "m", template }] }), b = d.boards[0]!;
    expect(b.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(["D0","D1","D2","D3","D4","D5","D6"]);
    expect(b.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(["5V","GND","3V3","D10","D9","D8","D7"]);
    expect(b.pins).toHaveLength(15);
    pads.forEach((pad,n) => {
      expect(resolveBoardPin(b,pad)?.id).toBe(`D${n}`);
      expect(lookupPinProfile(b,resolveBoardPin(b,pad)!)?.maxVoltage).toBe("3.3V");
    });
    expect(getBoardDatabaseEntry(template)?.hardware).toBeUndefined();
    const reloaded = normalizeWiringSpec(JSON.parse(JSON.stringify({title:"Saved",boards:[{id:"m",...boardToLibrarySpec(b)}]})));
    expect(reloaded.boards[0]!.pins).toEqual(b.pins);
  });
  it("exports only verified board mappings", () => {
    const d = normalizeWiringSpec({ title:"Pins", boards:[{id:"m",template},{id:"r",kind:"resistor"}],wires:[{from:"m.D6",to:"r.A"}] });
    if (["samd21","nrf52840","mg24","ra4m1"].includes(slug)) {
      expect(getPartCapabilities(d.boards[0]!).firmwareExport).toBe(false);
      expect(extractFirmwarePinMap(d)).toEqual([]);
    } else {
      expect(generateFirmwarePinMap(d,"arduino").entries[0]?.pinCode).toBe(pads[6]!.replace("GPIO",""));
      expect(generateFirmwarePinMap(d,"circuitpython").entries[0]?.circuitPyPin).toBe("board.D6");
    }
  });
});
it("distinguishes RP2350 D3 from RP2040 ADC3 and exposes C5 edge straps", () => {
  const get = (slug:string) => normalizeWiringSpec({title:"Compare",boards:[{id:"m",template:`seeed/xiao-${slug}`}]}).boards[0]!;
  expect(resolveBoardPin(get("rp2040"),"A3")?.id).toBe("D3");
  expect(resolveBoardPin(get("rp2350"),"A3")).toBeUndefined();
  const c5=get("esp32c5");
  expect(["D2","D3"].map(id=>lookupPinProfile(c5,resolveBoardPin(c5,id)!)?.strapping)).toEqual([true,true]);
});
