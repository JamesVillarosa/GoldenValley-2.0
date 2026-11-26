import { describe, expect, it } from "vitest";
import { alarmFor, isLocked } from "@/lib/alarm";

// 2 = Tuesday, 1 = Monday, 0 = Sunday. Target 5 sales today.
const day = (sales: number, paid = 0) => ({ sales, paid, target: 5 });

describe("alarmFor", () => {
  it.each([
    ["12:59", 2, day(0), false, null],
    ["13:00", 2, day(4), false, "lunch"],
    ["13:00", 2, day(5), false, null],
    ["18:59", 2, day(10), false, null],
    ["19:00", 2, day(10, 2), false, "evening"],
    ["19:00", 2, day(10, 3), false, null],
    ["19:00", 1, day(10), false, null],
    ["20:00", 1, day(2), false, "lunch"],
    ["19:00", 0, day(0), false, null],
    ["08:00", 2, day(10, 10), true, null],
    ["13:00", 2, day(10, 10), true, "unpaid"],
  ] as const)("at %s weekday=%s %o locked=%s rings %s", (time, weekday, today, locked, expected) => {
    expect(alarmFor(time, weekday, today, locked)).toBe(expected);
  });
  it("locks only above 80% unpaid", () => {
    expect([isLocked(74, 68), isLocked(10, 8), isLocked(10, 9), isLocked(0, 0)]).toEqual([true, false, true, false]);
  });
});
