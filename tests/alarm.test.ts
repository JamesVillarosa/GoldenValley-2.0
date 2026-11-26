import { describe, expect, it } from "vitest";
import { alarmFor, isLocked } from "@/lib/alarm";

// 2 = Tuesday, 1 = Monday, 0 = Sunday.
describe("alarmFor", () => {
  it.each([
    ["12:59", 2, false, false, false, null],
    ["13:00", 2, false, false, false, "lunch"],
    ["13:00", 2, true, false, false, null],
    ["18:59", 2, true, false, false, null],
    ["19:00", 2, true, false, false, "evening"],
    ["19:00", 2, true, true, false, null],
    ["19:00", 1, true, false, false, null],
    ["20:00", 1, false, false, false, "lunch"],
    ["19:00", 0, false, false, false, null],
    ["08:00", 2, true, true, true, null],
    ["13:00", 2, true, true, true, "unpaid"],
    ["19:00", 0, false, false, true, null],
  ])("at %s weekday=%s sales=%s checked=%s locked=%s rings %s", (time, weekday, sales, checked, locked, expected) => {
    expect(alarmFor(time, weekday, sales, checked, locked)).toBe(expected);
  });
  it("locks only above 80% unpaid", () => {
    expect([isLocked(74, 68), isLocked(10, 8), isLocked(10, 9), isLocked(0, 0)]).toEqual([true, false, true, false]);
  });
});
