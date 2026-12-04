import { describe, expect, it } from "vitest";
import { stepNumberValue } from "../numberInput.js";

describe("number input stepping", () => {
  it.each([
    ["9", 0.1, 0, 30, "9.1"],
    ["9", -0.1, 0, 30, "8.9"],
    ["3.3", 0.1, 0, 30, "3.4"],
    ["0.5", -0.1, 0.01, 10, "0.4"],
    ["0.2", 0.1, 0, 10, "0.3"],
    ["0.0001", 1, 0.0001, 100000, "1.0001"],
    ["220", 10, 1, 10000000, "230"],
    ["30", 0.1, 0, 30, "30"],
    ["0.01", -0.1, 0.01, 10, "0.01"],
    ["", 0.1, 1.2, 48, "1.3"],
  ])("steps %s by %s within limits", (value, delta, min, max, expected) => {
    expect(stepNumberValue(value, delta, min, max)).toBe(expected);
  });
});
