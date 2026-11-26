import { describe, expect, it } from "vitest";
import { alarmFor, isLocked } from "@/lib/alarm";

describe("alarmFor", () => {
  it.each([
    ["12:59", false, false, false, null],
    ["13:00", false, false, false, "lunch"],
    ["13:00", false, true, false, null],
    ["18:29", false, true, false, null],
    ["18:30", false, true, false, "evening"],
    ["18:30", false, true, true, null],
    ["20:00", false, false, false, "lunch"],
    ["19:00", true, false, false, null],
  ])("at %s closed=%s sales=%s checked=%s rings %s", (time, closed, sales, checked, expected) => {
    expect(alarmFor(time, closed, sales, checked)).toBe(expected);
  });
  it("rings unpaid from 6 am over every other alarm, never on Sunday", () => {
    expect(alarmFor("05:59", false, false, false, true)).toBe(null);
    expect(alarmFor("06:00", false, true, true, true)).toBe("unpaid");
    expect(alarmFor("19:00", false, false, false, true)).toBe("unpaid");
    expect(alarmFor("19:00", true, false, false, true)).toBe(null);
  });
  it("locks only above 80% unpaid", () => {
    expect([isLocked(74, 68), isLocked(10, 8), isLocked(10, 9), isLocked(0, 0)]).toEqual([true, false, true, false]);
  });
});
