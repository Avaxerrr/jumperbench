import { expect, it } from "vitest";
import { advanceBatterySoc, BatteryModelSchema, batteryOpenCircuitVoltage, BuckRippleModelSchema, ConverterCharacteristicsSchema,
  converterEfficiencyAtCurrent, converterInputCurrentMa, estimateBuckRipple, startupMultiplier, thermalTemperatureC, WireElectricalSchema, wireResistanceOhms } from "../powerPhysics.js";

it("preserves legacy wire behavior and calculates copper geometry with temperature and contacts", () => {
  expect(wireResistanceOhms({})).toBe(.1);
  expect(wireResistanceOhms({ electrical: { resistanceOhms: .2, contactResistanceOhms: .03 } })).toBeCloseTo(.23,12);
  expect(wireResistanceOhms({ electrical: { lengthM: 1, crossSectionMm2: 1 } })).toBeCloseTo(.017241,9);
  expect(wireResistanceOhms({ electrical: { lengthM: 1, crossSectionMm2: 1, temperatureC: 100 } })).toBeCloseTo(.017241 * 1.3144,9);
  const awg = wireResistanceOhms({ electrical: { lengthM: 1, awg: 36 } });
  expect(awg).toBeCloseTo(.017241 / (Math.PI * .127 ** 2 / 4),9);
});
it.each([{resistanceOhms:0},{resistanceOhms:.1,lengthM:1,awg:24},{lengthM:1},{lengthM:1,awg:24,crossSectionMm2:1},
  {lengthM:.00001,awg:0},{lengthM:1,awg:24,temperatureC:200},{resistanceOhms:NaN}])("rejects ambiguous or unsupported wire inputs: %j", electrical => {
  expect(WireElectricalSchema.safeParse(electrical).success).toBe(false);
});
it("interpolates efficiency and exposes unsupported curve extrapolation", () => {
  const curve = ConverterCharacteristicsSchema.parse({efficiencyCurve:[{outputCurrentMa:10,efficiency:.8},{outputCurrentMa:110,efficiency:.9}]});
  expect(converterEfficiencyAtCurrent(curve,60,.5)).toEqual({efficiency:.8500000000000001,withinRange:true});
  expect(converterEfficiencyAtCurrent(curve,0,.5)).toEqual({efficiency:.8,withinRange:false});
  expect(converterEfficiencyAtCurrent(curve,200,.5)).toEqual({efficiency:.9,withinRange:false});
  expect(ConverterCharacteristicsSchema.safeParse({efficiencyCurve:[{outputCurrentMa:10,efficiency:.8},{outputCurrentMa:10,efficiency:.9}]}).success).toBe(false);
});
it("distinguishes linear-regulator current from switching-converter power balance", () => {
  expect(converterInputCurrentMa(12,5,100,.9,1)).toBeCloseTo(47.296296,5);
  expect(converterInputCurrentMa(12,5,100,.9,1,"linear")).toBe(101);
});
it("evaluates explicitly timed startup demand without treating the envelope as switching behavior", () => {
  expect(startupMultiplier({durationMs:20,currentMultiplier:5},0)).toBe(5);
  expect(startupMultiplier({durationMs:20,currentMultiplier:5},19.9)).toBe(5);
  expect(startupMultiplier({durationMs:20,currentMultiplier:5},20)).toBe(1);
  expect(startupMultiplier({durationMs:20,currentMultiplier:5})).toBe(1);
});
it("matches steady heat flow and the exact single-RC thermal step", () => {
  const thermal={ambientC:25,thermalResistanceCPerW:100,maxTemperatureC:150,heatCapacityJPerC:2};
  expect(thermalTemperatureC(thermal,1000)).toBe(125);
  expect(thermalTemperatureC(thermal,1000,25,200)).toBeCloseTo(125-100/Math.E,10);
  expect(thermalTemperatureC(thermal,0,125,200)).toBeCloseTo(25+100/Math.E,10);
});
it("calculates ideal CCM buck ripple and rejects DCM/boost operating points", () => {
  const ripple=BuckRippleModelSchema.parse({inductanceUh:47,outputCapacitanceUf:100,esrOhms:.05,switchingFrequencyKhz:100});
  const result=estimateBuckRipple(ripple,12,5,1000);
  expect(result.valid).toBe(true); expect(result.inductorRippleMa).toBeCloseTo(620.5673759,5); expect(result.outputRippleMv).toBeCloseTo(38.78546099,5);
  expect(estimateBuckRipple(ripple,12,5,10).valid).toBe(false);
  expect(estimateBuckRipple(ripple,3,5,1000).valid).toBe(false);
});
const battery=BatteryModelSchema.parse({capacityMah:1000,initialSoc:1,internalResistanceOhms:.1,ocvCurve:[{soc:0,voltageV:3},{soc:1,voltageV:4.2}],maxDischargeMa:2000,maxChargeMa:500});
it("interpolates battery OCV and integrates signed coulombs with declared efficiencies", () => {
  expect(batteryOpenCircuitVoltage(battery,.5)).toBeCloseTo(3.6,12);
  expect(advanceBatterySoc(battery,1,1000,360).soc).toBeCloseTo(.9,12);
  expect(advanceBatterySoc({...battery,chargeEfficiency:.9},.5,-500,3600).soc).toBeCloseTo(.95,12);
  expect(advanceBatterySoc({...battery,dischargeEfficiency:.5},1,1000,360).soc).toBeCloseTo(.8,12);
});
it("exposes battery current/full/cutoff boundaries without inventing a charge controller", () => {
  expect(advanceBatterySoc({...battery,maxChargeMa:undefined},.5,-100,10).issues).toContain("Charging current is present but no charging-current model/limit was declared.");
  expect(advanceBatterySoc(battery,1,-500,3600).issues.join(" ")).toContain("full SOC");
  expect(advanceBatterySoc({...battery,minSoc:.1},.2,1000,3600).issues.join(" ")).toContain("cutoff");
  expect(BatteryModelSchema.safeParse({...battery,ocvCurve:[{soc:.1,voltageV:3},{soc:1,voltageV:4.2}]}).success).toBe(false);
});
